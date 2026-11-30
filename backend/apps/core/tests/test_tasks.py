from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from django.utils import timezone

from apps.core.tasks import expire_ready_reservations, send_due_soon_reminders, send_overdue_notifications
from apps.library.models import AuditLog, Book, BookCopy, Branch, BorrowTransaction, Reservation

User = get_user_model()


class NotificationTaskTests(TestCase):
    def setUp(self):
        self.member = User.objects.create_user("member", email="member@example.com", password="strong-password-123")
        self.branch = Branch.objects.create(name="Main", code="main")
        self.book = Book.objects.create(title="Background Jobs")

    def loan(self, accession, due_date):
        copy = BookCopy.objects.create(book=self.book, branch=self.branch, accession_number=accession, status=BookCopy.Status.BORROWED)
        return BorrowTransaction.objects.create(member=self.member, book_copy=copy, due_date=due_date)

    def test_due_soon_and_overdue_notifications_are_idempotent_for_today(self):
        self.loan("DUE", timezone.localdate() + timedelta(days=1))
        self.loan("LATE", timezone.localdate() - timedelta(days=1))
        self.assertEqual(send_due_soon_reminders.run(), {"sent": 1})
        self.assertEqual(send_due_soon_reminders.run(), {"sent": 0})
        self.assertEqual(send_overdue_notifications.run(), {"sent": 1})
        self.assertEqual(send_overdue_notifications.run(), {"sent": 0})
        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(AuditLog.objects.filter(action__in=["loan.reminder_sent", "loan.overdue_notice_sent"]).count(), 2)

    def test_expired_ready_reservation_releases_reserved_copy(self):
        copy = BookCopy.objects.create(book=self.book, branch=self.branch, accession_number="RES", status=BookCopy.Status.RESERVED)
        reservation = Reservation.objects.create(member=self.member, book=self.book, status=Reservation.Status.READY, ready_until=timezone.now() - timedelta(seconds=1))
        self.assertEqual(expire_ready_reservations.run(), {"expired": 1})
        reservation.refresh_from_db(); copy.refresh_from_db()
        self.assertEqual(reservation.status, Reservation.Status.EXPIRED)
        self.assertEqual(copy.status, BookCopy.Status.AVAILABLE)
