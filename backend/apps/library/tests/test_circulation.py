from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.library.models import Book, BookCopy, Branch, BorrowTransaction, Fine, Reservation
from apps.library.services import borrow_copy, reserve_book, return_copy

User = get_user_model()


class CirculationServiceTests(TestCase):
    def setUp(self):
        self.staff = User.objects.create_user("librarian", password="strong-password-123")
        self.member = User.objects.create_user("member", password="strong-password-123")
        self.other_member = User.objects.create_user("other", password="strong-password-123")
        self.branch = Branch.objects.create(name="Main", code="main")
        self.book = Book.objects.create(title="Reliable Systems")
        self.copy = BookCopy.objects.create(book=self.book, branch=self.branch, accession_number="ACC-001")

    def test_borrow_prevents_double_issue_and_return_creates_overdue_fine_once(self):
        loan = borrow_copy(actor=self.staff, member=self.member, copy_id=self.copy.id, due_date=timezone.localdate() - timedelta(days=2))
        self.copy.refresh_from_db()
        self.assertEqual(self.copy.status, BookCopy.Status.BORROWED)
        with self.assertRaises(ValidationError):
            borrow_copy(actor=self.staff, member=self.other_member, copy_id=self.copy.id, due_date=timezone.localdate())
        return_copy(actor=self.staff, loan_id=loan.id)
        loan.refresh_from_db(); self.copy.refresh_from_db()
        self.assertEqual(loan.status, BorrowTransaction.Status.RETURNED)
        self.assertEqual(self.copy.status, BookCopy.Status.AVAILABLE)
        self.assertEqual(Fine.objects.filter(transaction=loan).count(), 1)
        with self.assertRaises(ValidationError):
            return_copy(actor=self.staff, loan_id=loan.id)

    def test_return_reserves_copy_for_first_waiting_member(self):
        loan = borrow_copy(actor=self.staff, member=self.member, copy_id=self.copy.id, due_date=timezone.localdate())
        reservation = Reservation.objects.create(member=self.other_member, book=self.book)
        return_copy(actor=self.staff, loan_id=loan.id)
        self.copy.refresh_from_db(); reservation.refresh_from_db()
        self.assertEqual(self.copy.status, BookCopy.Status.RESERVED)
        self.assertEqual(reservation.status, Reservation.Status.READY)

    def test_reservation_is_rejected_when_copy_is_available(self):
        with self.assertRaises(ValidationError):
            reserve_book(member=self.member, book=self.book)
