import logging
from datetime import timedelta

from celery import shared_task
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from apps.library.models import AuditLog, BookCopy, BorrowTransaction, Reservation

logger = logging.getLogger(__name__)


@shared_task(bind=True, autoretry_for=(ConnectionError,), retry_backoff=True, retry_kwargs={"max_retries": 3})
def verify_worker_task(self, value: str = "ok") -> dict[str, str]:
    """A deterministic operational task used to verify broker and worker delivery."""
    logger.info("Celery worker verification task completed: %s", self.request.id)
    return {"task_id": self.request.id, "value": value}


def _was_notified(loan: BorrowTransaction, action: str, notification_date: str) -> bool:
    return AuditLog.objects.filter(
        action=action,
        object_type=loan._meta.label,
        object_id=str(loan.pk),
        metadata__notification_date=notification_date,
    ).exists()


def _send_loan_email(loan: BorrowTransaction, action: str, subject: str, body: str) -> bool:
    """Send once per loan/action/day, recording delivery only after mail succeeds."""
    notification_date = timezone.localdate().isoformat()
    if not loan.member.email or _was_notified(loan, action, notification_date):
        return False
    send_mail(subject, body, None, [loan.member.email], fail_silently=False)
    AuditLog.objects.create(
        actor=None,
        action=action,
        object_type=loan._meta.label,
        object_id=str(loan.pk),
        metadata={"notification_date": notification_date, "email": loan.member.email},
    )
    return True


@shared_task(bind=True, autoretry_for=(ConnectionError,), retry_backoff=True, retry_kwargs={"max_retries": 3})
def send_due_soon_reminders(self) -> dict[str, int]:
    """Email members once when an active loan is due in the next two days."""
    today, sent = timezone.localdate(), 0
    loans = BorrowTransaction.objects.filter(
        status=BorrowTransaction.Status.ACTIVE, due_date__range=(today, today + timedelta(days=2))
    ).select_related("member", "book_copy__book")
    for loan in loans:
        if _send_loan_email(loan, "loan.reminder_sent", "Library book return reminder", f"Your copy of '{loan.book_copy.book.title}' is due on {loan.due_date:%d %b %Y}. Please return or renew it before the due date."):
            sent += 1
    logger.info("Sent %s due-soon reminder(s)", sent)
    return {"sent": sent}


@shared_task(bind=True, autoretry_for=(ConnectionError,), retry_backoff=True, retry_kwargs={"max_retries": 3})
def send_overdue_notifications(self) -> dict[str, int]:
    """Email members with overdue active loans; duplicate sends are suppressed per day."""
    today, sent = timezone.localdate(), 0
    loans = BorrowTransaction.objects.filter(
        status=BorrowTransaction.Status.ACTIVE, due_date__lt=today
    ).select_related("member", "book_copy__book")
    for loan in loans:
        overdue_days = (today - loan.due_date).days
        if _send_loan_email(loan, "loan.overdue_notice_sent", "Library book overdue notice", f"Your copy of '{loan.book_copy.book.title}' was due on {loan.due_date:%d %b %Y} and is {overdue_days} day(s) overdue. Please return it as soon as possible."):
            sent += 1
    logger.info("Sent %s overdue notice(s)", sent)
    return {"sent": sent}


@shared_task
def expire_ready_reservations() -> dict[str, int]:
    """Release copies whose ready-for-collection reservation has expired."""
    now, expired = timezone.now(), 0
    with transaction.atomic():
        reservations = list(Reservation.objects.select_for_update().filter(status=Reservation.Status.READY, ready_until__lt=now))
        for reservation in reservations:
            reservation.status = Reservation.Status.EXPIRED
            reservation.save(update_fields=["status", "updated_at"])
            BookCopy.objects.filter(book=reservation.book, status=BookCopy.Status.RESERVED).update(status=BookCopy.Status.AVAILABLE, updated_at=now)
            AuditLog.objects.create(actor=None, action="reservation.expired", object_type=reservation._meta.label, object_id=str(reservation.pk))
            expired += 1
    logger.info("Expired %s ready reservation(s)", expired)
    return {"expired": expired}
