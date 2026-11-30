from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.library.models import AuditLog, BookCopy, BorrowTransaction, Fine, FinePayment, Reservation


def audit(actor, action: str, obj, metadata: dict | None = None) -> None:
    AuditLog.objects.create(actor=actor, action=action, object_type=obj._meta.label, object_id=str(obj.pk), metadata=metadata or {})


@transaction.atomic
def borrow_copy(*, actor, member, copy_id: int, due_date):
    copy = BookCopy.objects.select_for_update().select_related("book").get(pk=copy_id)
    if copy.status != BookCopy.Status.AVAILABLE:
        raise ValidationError({"copy": "This copy is not available."})
    first_reservation = Reservation.objects.select_for_update().filter(book=copy.book, status=Reservation.Status.ACTIVE).order_by("created_at").first()
    if first_reservation and first_reservation.member_id != member.id:
        raise ValidationError({"copy": "This copy is reserved for another member."})
    loan = BorrowTransaction.objects.create(member=member, book_copy=copy, issued_by=actor, due_date=due_date)
    copy.status = BookCopy.Status.BORROWED
    copy.save(update_fields=["status", "updated_at"])
    if first_reservation:
        first_reservation.status = Reservation.Status.FULFILLED
        first_reservation.save(update_fields=["status", "updated_at"])
    audit(actor, "borrow.created", loan, {"copy_id": copy.id})
    return loan


@transaction.atomic
def return_copy(*, actor, loan_id: int):
    loan = BorrowTransaction.objects.select_for_update().select_related("book_copy__book", "member").get(pk=loan_id)
    if loan.status != BorrowTransaction.Status.ACTIVE:
        raise ValidationError({"transaction": "Only an active loan can be returned."})
    now = timezone.now()
    loan.status, loan.returned_at = BorrowTransaction.Status.RETURNED, now
    loan.save(update_fields=["status", "returned_at", "updated_at"])
    copy = loan.book_copy
    next_reservation = Reservation.objects.select_for_update().filter(book=copy.book, status=Reservation.Status.ACTIVE).order_by("created_at").first()
    copy.status = BookCopy.Status.RESERVED if next_reservation else BookCopy.Status.AVAILABLE
    copy.save(update_fields=["status", "updated_at"])
    if next_reservation:
        next_reservation.status = Reservation.Status.READY
        next_reservation.ready_until = now + timedelta(days=3)
        next_reservation.save(update_fields=["status", "ready_until", "updated_at"])
    if loan.due_date < now.date():
        days = (now.date() - loan.due_date).days
        Fine.objects.get_or_create(transaction=loan, defaults={"member": loan.member, "amount": Decimal(days) * Decimal("5.00"), "reason": f"Overdue by {days} day(s)"})
    audit(actor, "borrow.returned", loan)
    return loan


@transaction.atomic
def renew_loan(*, actor, loan_id: int, days: int = 14):
    loan = BorrowTransaction.objects.select_for_update().select_related("book_copy__book").get(pk=loan_id)
    if loan.status != BorrowTransaction.Status.ACTIVE:
        raise ValidationError({"transaction": "Only an active loan can be renewed."})
    if loan.renewal_count >= 2:
        raise ValidationError({"transaction": "Renewal limit reached."})
    if Reservation.objects.filter(book=loan.book_copy.book, status__in=[Reservation.Status.ACTIVE, Reservation.Status.READY]).exclude(member=loan.member).exists():
        raise ValidationError({"transaction": "Cannot renew while another member is waiting."})
    loan.due_date += timedelta(days=days)
    loan.renewal_count += 1
    loan.save(update_fields=["due_date", "renewal_count", "updated_at"])
    audit(actor, "borrow.renewed", loan)
    return loan


@transaction.atomic
def reserve_book(*, member, book, branch=None):
    if book.copies.filter(status=BookCopy.Status.AVAILABLE).exists():
        raise ValidationError({"book": "An available copy exists; borrow it instead of reserving."})
    reservation, created = Reservation.objects.get_or_create(member=member, book=book, status=Reservation.Status.ACTIVE, defaults={"branch": branch})
    if not created:
        raise ValidationError({"book": "You already have an active reservation."})
    audit(member, "reservation.created", reservation)
    return reservation


@transaction.atomic
def record_fine_payment(*, actor, fine_id: int, amount, reference=""):
    fine = Fine.objects.select_for_update().get(pk=fine_id)
    if fine.status != Fine.Status.OPEN:
        raise ValidationError({"fine": "Fine is not open for payment."})
    paid = fine.payments.filter(status=FinePayment.Status.RECORDED).aggregate(total=Sum("amount"))["total"] or Decimal("0")
    if Decimal(amount) > fine.amount - paid:
        raise ValidationError({"amount": "Payment exceeds outstanding balance."})
    payment = FinePayment.objects.create(fine=fine, amount=amount, reference=reference, recorded_by=actor)
    if paid + Decimal(amount) == fine.amount:
        fine.status = Fine.Status.PAID
        fine.save(update_fields=["status", "updated_at"])
    audit(actor, "fine.payment_recorded", payment)
    return payment
