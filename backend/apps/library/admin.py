from django.contrib import admin
from django.db.models import Sum

from apps.library.models import AuditLog, Author, Book, BookCopy, BorrowTransaction, Branch, Category, Fine, FinePayment, Publisher, Reservation, UserProfile


@admin.register(Author)
class AuthorAdmin(admin.ModelAdmin):
    search_fields = ("name",)
    list_display = ("name", "created_at")


@admin.register(Publisher)
class PublisherAdmin(admin.ModelAdmin):
    search_fields = ("name",)
    list_display = ("name", "website", "created_at")


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    search_fields = ("name",)
    list_display = ("name", "created_at")


@admin.register(Branch)
class BranchAdmin(admin.ModelAdmin):
    search_fields = ("name", "code")
    list_display = ("name", "code", "is_active")
    list_filter = ("is_active",)


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    search_fields = ("title", "isbn")
    list_display = ("title", "isbn", "language", "publisher", "is_archived")
    list_filter = ("language", "is_archived", "categories")
    filter_horizontal = ("authors", "categories")


@admin.register(BookCopy)
class BookCopyAdmin(admin.ModelAdmin):
    search_fields = ("accession_number", "barcode", "book__title")
    list_display = ("accession_number", "book", "branch", "status", "acquired_on")
    list_filter = ("status", "branch")


@admin.register(BorrowTransaction)
class BorrowTransactionAdmin(admin.ModelAdmin):
    search_fields = ("member__username", "member__email", "book_copy__accession_number", "book_copy__book__title")
    list_display = ("id", "member", "book_copy", "status", "due_date", "issued_at", "returned_at")
    list_filter = ("status", "due_date")
    readonly_fields = ("issued_at", "returned_at", "created_at", "updated_at")


@admin.register(Reservation)
class ReservationAdmin(admin.ModelAdmin):
    search_fields = ("member__username", "book__title")
    list_display = ("id", "member", "book", "branch", "status", "ready_until", "created_at")
    list_filter = ("status", "branch")


@admin.register(Fine)
class FineAdmin(admin.ModelAdmin):
    search_fields = ("member__username", "transaction__id")
    list_display = ("id", "member", "amount", "status", "reason", "created_at")
    list_filter = ("status",)


@admin.register(FinePayment)
class FinePaymentAdmin(admin.ModelAdmin):
    search_fields = ("fine__member__username", "reference")
    list_display = ("id", "fine", "amount", "status", "recorded_by", "created_at")
    list_filter = ("status",)


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    search_fields = ("user__username", "user__email")
    list_display = ("user", "role", "branch", "updated_at")
    list_filter = ("role", "branch")


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    search_fields = ("action", "object_type", "object_id", "actor__username")
    list_display = ("created_at", "actor", "action", "object_type", "object_id")
    list_filter = ("action", "object_type")
    readonly_fields = ("actor", "action", "object_type", "object_id", "metadata", "created_at")
    ordering = ("-created_at",)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


_original_index = admin.site.index


def library_dashboard(request, extra_context=None):
    from django.contrib.auth import get_user_model

    context = {
        "library_dashboard": {
            "books": Book.objects.filter(is_archived=False).count(),
            "copies": BookCopy.objects.count(),
            "available_copies": BookCopy.objects.filter(status=BookCopy.Status.AVAILABLE).count(),
            "active_loans": BorrowTransaction.objects.filter(status=BorrowTransaction.Status.ACTIVE).count(),
            "overdue_loans": BorrowTransaction.objects.filter(status=BorrowTransaction.Status.ACTIVE, due_date__lt=__import__("django.utils.timezone", fromlist=["localdate"]).localdate()).count(),
            "active_reservations": Reservation.objects.filter(status__in=[Reservation.Status.ACTIVE, Reservation.Status.READY]).count(),
            "open_fines": Fine.objects.filter(status=Fine.Status.OPEN).aggregate(total=Sum("amount"))["total"] or 0,
            "users": get_user_model().objects.count(),
        }
    }
    context.update(extra_context or {})
    return _original_index(request, context)


admin.site.index = library_dashboard
admin.site.index_template = "admin/library_dashboard.html"
