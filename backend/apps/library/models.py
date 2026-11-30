from __future__ import annotations

from datetime import date
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class UserProfile(TimeStampedModel):
    class Role(models.TextChoices):
        SUPER_ADMIN = "super_admin", "Super Admin"
        LIBRARY_ADMIN = "library_admin", "Library Admin"
        LIBRARIAN = "librarian", "Librarian"
        MEMBER = "member", "Member"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="library_profile")
    role = models.CharField(max_length=32, choices=Role.choices, default=Role.MEMBER, db_index=True)
    branch = models.ForeignKey("Branch", null=True, blank=True, on_delete=models.SET_NULL, related_name="staff_profiles")


class Branch(TimeStampedModel):
    name = models.CharField(max_length=120, unique=True)
    code = models.SlugField(max_length=32, unique=True)
    address = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class Author(TimeStampedModel):
    name = models.CharField(max_length=160, unique=True)
    biography = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]


class Publisher(TimeStampedModel):
    name = models.CharField(max_length=160, unique=True)
    website = models.URLField(blank=True)

    class Meta:
        ordering = ["name"]


class Category(TimeStampedModel):
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"


class Book(TimeStampedModel):
    title = models.CharField(max_length=300, db_index=True)
    isbn = models.CharField(max_length=20, unique=True, null=True, blank=True)
    description = models.TextField(blank=True)
    publication_date = models.DateField(null=True, blank=True)
    language = models.CharField(max_length=64, default="English")
    edition = models.CharField(max_length=80, blank=True)
    publisher = models.ForeignKey(Publisher, null=True, blank=True, on_delete=models.SET_NULL, related_name="books")
    authors = models.ManyToManyField(Author, related_name="books", blank=True)
    categories = models.ManyToManyField(Category, related_name="books", blank=True)
    is_archived = models.BooleanField(default=False, db_index=True)

    class Meta:
        indexes = [models.Index(fields=["title", "is_archived"]), models.Index(fields=["language"])]
        ordering = ["title"]


class BookCopy(TimeStampedModel):
    class Status(models.TextChoices):
        AVAILABLE = "available", "Available"
        BORROWED = "borrowed", "Borrowed"
        RESERVED = "reserved", "Reserved"
        MAINTENANCE = "maintenance", "Maintenance"
        LOST = "lost", "Lost"
        RETIRED = "retired", "Retired"

    book = models.ForeignKey(Book, on_delete=models.PROTECT, related_name="copies")
    branch = models.ForeignKey(Branch, on_delete=models.PROTECT, related_name="copies")
    accession_number = models.CharField(max_length=80, unique=True)
    barcode = models.CharField(max_length=80, unique=True, null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.AVAILABLE, db_index=True)
    acquired_on = models.DateField(default=date.today)
    acquisition_cost = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(Decimal("0"))])

    class Meta:
        indexes = [models.Index(fields=["book", "branch", "status"])]


class BorrowTransaction(TimeStampedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        RETURNED = "returned", "Returned"
        LOST = "lost", "Lost"

    member = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="borrow_transactions")
    book_copy = models.ForeignKey(BookCopy, on_delete=models.PROTECT, related_name="borrow_transactions")
    issued_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="issued_transactions")
    issued_at = models.DateTimeField(default=timezone.now)
    due_date = models.DateField()
    returned_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    renewal_count = models.PositiveSmallIntegerField(default=0)

    class Meta:
        indexes = [models.Index(fields=["member", "status"]), models.Index(fields=["due_date", "status"])]
        constraints = [models.UniqueConstraint(fields=["book_copy"], condition=Q(status="active"), name="one_active_loan_per_copy")]


class Reservation(TimeStampedModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        READY = "ready", "Ready for collection"
        FULFILLED = "fulfilled", "Fulfilled"
        CANCELLED = "cancelled", "Cancelled"
        EXPIRED = "expired", "Expired"

    member = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reservations")
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="reservations")
    branch = models.ForeignKey(Branch, null=True, blank=True, on_delete=models.SET_NULL, related_name="reservations")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    ready_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [models.UniqueConstraint(fields=["member", "book"], condition=Q(status__in=["active", "ready"]), name="one_open_reservation_per_member_book")]


class Fine(TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        PAID = "paid", "Paid"
        WAIVED = "waived", "Waived"

    transaction = models.OneToOneField(BorrowTransaction, on_delete=models.PROTECT, related_name="fine")
    member = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="fines")
    amount = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0"))])
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.OPEN, db_index=True)
    reason = models.CharField(max_length=255)


class FinePayment(TimeStampedModel):
    class Status(models.TextChoices):
        RECORDED = "recorded", "Recorded"
        VOID = "void", "Void"

    fine = models.ForeignKey(Fine, on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="recorded_fine_payments")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.RECORDED)
    reference = models.CharField(max_length=100, blank=True)


class AuditLog(models.Model):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="audit_events")
    action = models.CharField(max_length=80, db_index=True)
    object_type = models.CharField(max_length=80)
    object_id = models.CharField(max_length=80)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [models.Index(fields=["object_type", "object_id"])]
