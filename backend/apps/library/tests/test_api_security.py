from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.library.models import Book, BookCopy, Branch, BorrowTransaction, UserProfile

User = get_user_model()


class LibraryApiSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.admin = User.objects.create_user("admin", email="admin@example.com", password="strong-password-123")
        UserProfile.objects.create(user=self.admin, role=UserProfile.Role.LIBRARY_ADMIN)
        self.librarian = User.objects.create_user("librarian", password="strong-password-123")
        UserProfile.objects.create(user=self.librarian, role=UserProfile.Role.LIBRARIAN)
        self.member = User.objects.create_user("member", password="strong-password-123")
        UserProfile.objects.create(user=self.member, role=UserProfile.Role.MEMBER)
        self.other_member = User.objects.create_user("other-member", password="strong-password-123")
        UserProfile.objects.create(user=self.other_member, role=UserProfile.Role.MEMBER)
        self.branch = Branch.objects.create(name="Main", code="main")
        self.book = Book.objects.create(title="Secure APIs", language="English")
        self.copy = BookCopy.objects.create(book=self.book, branch=self.branch, accession_number="COPY-1")
        self.loan = BorrowTransaction.objects.create(member=self.member, book_copy=self.copy, issued_by=self.librarian, due_date=timezone.localdate())

    def authenticate(self, user):
        self.client.force_authenticate(user)

    def test_login_accepts_email_and_logout_blacklists_refresh_token(self):
        login = self.client.post("/api/v1/auth/login/", {"email": self.admin.email, "password": "strong-password-123"}, format="json")
        self.assertEqual(login.status_code, 200)
        self.assertIn("access", login.data)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        self.assertEqual(self.client.post("/api/v1/auth/logout/", {"refresh": login.data["refresh"]}, format="json").status_code, 204)
        self.assertEqual(self.client.post("/api/v1/auth/login/refresh/", {"refresh": login.data["refresh"]}, format="json").status_code, 401)

    def test_unauthenticated_requests_are_rejected_and_members_cannot_write_catalog(self):
        self.assertEqual(self.client.get("/api/v1/books/").status_code, 401)
        self.authenticate(self.member)
        response = self.client.post("/api/v1/books/", {"title": "No permission", "language": "English"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_member_can_only_view_their_own_loans(self):
        other_copy = BookCopy.objects.create(book=self.book, branch=self.branch, accession_number="COPY-2")
        BorrowTransaction.objects.create(member=self.other_member, book_copy=other_copy, issued_by=self.librarian, due_date=timezone.localdate())
        self.authenticate(self.member)
        response = self.client.get("/api/v1/loans/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["member"], self.member.id)

    def test_staff_catalog_filter_search_and_pagination_are_enforced(self):
        Book.objects.create(title="Python Patterns", language="English")
        Book.objects.create(title="Python Testing", language="English")
        Book.objects.create(title="French Poetry", language="French")
        self.authenticate(self.librarian)
        response = self.client.get("/api/v1/books/?language=English&search=Python&page_size=1&ordering=title")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)
        self.assertIsNotNone(response.data["next"])
        self.assertEqual(response.data["results"][0]["title"], "Python Patterns")

    def test_dashboard_is_staff_only_and_uses_cache(self):
        self.authenticate(self.member)
        self.assertEqual(self.client.get("/api/v1/dashboard/").status_code, 403)
        self.authenticate(self.librarian)
        with patch("apps.library.views.cache") as cache_mock:
            cache_mock.get.return_value = {"books": 99}
            response = self.client.get("/api/v1/dashboard/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"books": 99})
        cache_mock.set.assert_not_called()

    def test_borrow_endpoint_rejects_missing_or_invalid_member_without_500(self):
        self.authenticate(self.librarian)
        self.assertEqual(self.client.post("/api/v1/loans/borrow/", {}, format="json").status_code, 400)
        response = self.client.post("/api/v1/loans/borrow/", {"member": 99999, "copy": self.copy.id, "due_date": str(timezone.localdate() + timedelta(days=7))}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_superuser_can_view_library_admin_dashboard(self):
        superuser = User.objects.create_superuser("root", "root@example.com", "strong-password-123")
        self.client.force_login(superuser)
        response = self.client.get("/admin/")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Library Operations Dashboard")
        self.assertContains(response, "Active loans")

    def test_staff_can_reach_every_operational_collection_endpoint(self):
        self.authenticate(self.librarian)
        for endpoint in ("authors", "publishers", "categories", "branches", "books", "copies", "loans", "reservations", "fines", "dashboard"):
            with self.subTest(endpoint=endpoint):
                self.assertEqual(self.client.get(f"/api/v1/{endpoint}/").status_code, 200)
        self.authenticate(self.admin)
        self.assertEqual(self.client.get("/api/v1/users/").status_code, 200)
