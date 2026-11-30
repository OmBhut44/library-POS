from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.library.models import Author, Book, BookCopy, Branch, BorrowTransaction, Category, Fine, Publisher, Reservation
from apps.library.permissions import IsLibraryAdmin, IsLibraryStaff
from apps.library.serializers import AuthorSerializer, BookCopySerializer, BookSerializer, BorrowSerializer, BranchSerializer, CategorySerializer, DashboardSerializer, EmailOrUsernameTokenObtainPairSerializer, FinePaymentSerializer, FineSerializer, LoginRequestSerializer, LogoutSerializer, PublisherSerializer, ReservationSerializer, TokenPairSerializer, UserCreateSerializer, UserSerializer
from apps.library.services import borrow_copy, record_fine_payment, renew_loan, reserve_book, return_copy

User = get_user_model()

class StaffCrudViewSet(viewsets.ModelViewSet):
    permission_classes = [IsLibraryStaff]
    ordering_fields = ["id", "created_at", "updated_at", "name"]
class AuthorViewSet(StaffCrudViewSet): queryset, serializer_class, search_fields = Author.objects.all(), AuthorSerializer, ["name"]
class PublisherViewSet(StaffCrudViewSet): queryset, serializer_class, search_fields = Publisher.objects.all(), PublisherSerializer, ["name"]
class CategoryViewSet(StaffCrudViewSet): queryset, serializer_class, search_fields = Category.objects.all(), CategorySerializer, ["name"]
class BranchViewSet(StaffCrudViewSet): queryset, serializer_class, search_fields = Branch.objects.all(), BranchSerializer, ["name", "code"]

class BookViewSet(viewsets.ModelViewSet):
    serializer_class = BookSerializer
    search_fields = ["title", "isbn", "authors__name", "publisher__name", "categories__name"]
    filterset_fields = ["language", "publisher", "categories", "is_archived"]
    ordering_fields = ["id", "title", "created_at", "publication_date"]
    def get_permissions(self): return [IsLibraryStaff()] if self.action in {"create", "update", "partial_update", "destroy"} else [IsAuthenticated()]
    def get_queryset(self): return Book.objects.select_related("publisher").prefetch_related("authors", "categories").annotate(available_copies=Count("copies", filter=Q(copies__status=BookCopy.Status.AVAILABLE))).order_by("title", "pk")

class BookCopyViewSet(StaffCrudViewSet):
    serializer_class, filterset_fields = BookCopySerializer, ["book", "branch", "status"]
    def get_queryset(self): return BookCopy.objects.select_related("book", "branch").order_by("accession_number", "pk")

class BorrowViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class, permission_classes, filterset_fields = BorrowSerializer, [IsAuthenticated], ["status", "member", "book_copy"]
    ordering_fields = ["id", "issued_at", "due_date", "returned_at", "created_at"]
    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return BorrowTransaction.objects.none()
        qs = BorrowTransaction.objects.select_related("member", "book_copy__book", "issued_by").order_by("-issued_at", "-pk")
        return qs if IsLibraryStaff().has_permission(self.request, self) else qs.filter(member=self.request.user)
    @action(detail=False, methods=["post"], permission_classes=[IsLibraryStaff])
    def borrow(self, request):
        member_id, copy_id, due_date = request.data.get("member"), request.data.get("copy"), request.data.get("due_date")
        if not member_id or not copy_id or not due_date:
            return Response({"detail": "member, copy, and due_date are required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            member = User.objects.get(pk=member_id)
        except User.DoesNotExist:
            return Response({"member": "Member does not exist."}, status=status.HTTP_400_BAD_REQUEST)
        loan = borrow_copy(actor=request.user, member=member, copy_id=copy_id, due_date=due_date)
        return Response(BorrowSerializer(loan).data, status=status.HTTP_201_CREATED)
    @action(detail=True, methods=["post"], permission_classes=[IsLibraryStaff])
    def return_copy(self, request, pk=None): return Response(BorrowSerializer(return_copy(actor=request.user, loan_id=pk)).data)
    @action(detail=True, methods=["post"], permission_classes=[IsLibraryStaff])
    def renew(self, request, pk=None): return Response(BorrowSerializer(renew_loan(actor=request.user, loan_id=pk, days=int(request.data.get("days", 14)))).data)

class ReservationViewSet(viewsets.ModelViewSet):
    serializer_class, permission_classes, filterset_fields = ReservationSerializer, [IsAuthenticated], ["status", "book", "member"]
    ordering_fields = ["id", "created_at", "ready_until", "updated_at"]
    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Reservation.objects.none()
        qs = Reservation.objects.select_related("book", "member", "branch").order_by("created_at", "pk")
        return qs if IsLibraryStaff().has_permission(self.request, self) else qs.filter(member=self.request.user)
    def create(self, request, *args, **kwargs):
        try:
            book = Book.objects.get(pk=request.data.get("book"))
        except Book.DoesNotExist:
            return Response({"book": "Book does not exist."}, status=status.HTTP_400_BAD_REQUEST)
        reservation = reserve_book(member=request.user, book=book, branch=Branch.objects.filter(pk=request.data.get("branch")).first())
        return Response(self.get_serializer(reservation).data, status=status.HTTP_201_CREATED)
    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.member != request.user and not IsLibraryStaff().has_permission(request, self): return Response(status=status.HTTP_403_FORBIDDEN)
        instance.status = Reservation.Status.CANCELLED; instance.save(update_fields=["status", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)

class FineViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class, permission_classes = FineSerializer, [IsAuthenticated]
    filterset_fields, ordering_fields = ["status", "member"], ["id", "amount", "created_at", "updated_at"]
    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Fine.objects.none()
        qs = Fine.objects.select_related("member", "transaction").order_by("-created_at", "-pk")
        return qs if IsLibraryStaff().has_permission(self.request, self) else qs.filter(member=self.request.user)
    @action(detail=True, methods=["post"], permission_classes=[IsLibraryStaff])
    def pay(self, request, pk=None):
        payment = record_fine_payment(actor=request.user, fine_id=pk, amount=request.data["amount"], reference=request.data.get("reference", ""))
        return Response(FinePaymentSerializer(payment).data, status=status.HTTP_201_CREATED)

class LoginView(APIView):
    permission_classes, authentication_classes, throttle_classes, throttle_scope = [AllowAny], [], [ScopedRateThrottle], "login"
    serializer_class = LoginRequestSerializer
    def post(self, request):
        data = request.data.copy()
        data["username"] = data.get("username", data.get("email", ""))
        serializer = EmailOrUsernameTokenObtainPairSerializer(data=data); serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data)
class LogoutView(APIView):
    serializer_class = LogoutSerializer
    def post(self, request):
        try: RefreshToken(request.data["refresh"]).blacklist()
        except Exception: return Response({"detail": "Invalid refresh token."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_204_NO_CONTENT)
class MeView(APIView):
    serializer_class = UserSerializer
    def get(self, request): return Response(UserSerializer(request.user).data)
class UserViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    queryset, permission_classes = User.objects.select_related("library_profile").order_by("username", "pk"), [IsLibraryAdmin]
    def get_serializer_class(self): return UserCreateSerializer if self.action == "create" else UserSerializer
class DashboardView(APIView):
    permission_classes = [IsLibraryStaff]
    serializer_class = DashboardSerializer
    def get(self, request):
        key = "dashboard:summary"; payload = cache.get(key)
        if payload is None:
            payload = {"books": Book.objects.filter(is_archived=False).count(), "copies": BookCopy.objects.count(), "available_copies": BookCopy.objects.filter(status=BookCopy.Status.AVAILABLE).count(), "borrowed_copies": BookCopy.objects.filter(status=BookCopy.Status.BORROWED).count(), "overdue_loans": BorrowTransaction.objects.filter(status=BorrowTransaction.Status.ACTIVE, due_date__lt=timezone.localdate()).count(), "active_reservations": Reservation.objects.filter(status=Reservation.Status.ACTIVE).count(), "users": User.objects.count()}
            cache.set(key, payload)
        return Response(payload)
