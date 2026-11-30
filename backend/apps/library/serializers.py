from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.library.models import Author, Book, BookCopy, Branch, BorrowTransaction, Category, Fine, FinePayment, Publisher, Reservation, UserProfile

User = get_user_model()


class EmailOrUsernameTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Accept the UI's email field while retaining username-based logins."""

    username_field = "username"

    def validate(self, attrs):
        identifier = attrs.get("username", "").strip()
        if "@" in identifier:
            user = User.objects.filter(email__iexact=identifier).only("username").first()
            # Keep the normal authentication error response for unknown email addresses.
            if user:
                attrs["username"] = user.username
        return super().validate(attrs)


class LoginRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    username = serializers.CharField(required=False)
    password = serializers.CharField(write_only=True)


class TokenPairSerializer(serializers.Serializer):
    access = serializers.CharField(read_only=True)
    refresh = serializers.CharField(read_only=True)


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class DashboardSerializer(serializers.Serializer):
    books = serializers.IntegerField(read_only=True)
    copies = serializers.IntegerField(read_only=True)
    available_copies = serializers.IntegerField(read_only=True)
    borrowed_copies = serializers.IntegerField(read_only=True)
    overdue_loans = serializers.IntegerField(read_only=True)
    active_reservations = serializers.IntegerField(read_only=True)
    users = serializers.IntegerField(read_only=True)


class UserSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source="library_profile.role", read_only=True)
    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "email", "role"]


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=12)
    role = serializers.ChoiceField(choices=UserProfile.Role.choices, default=UserProfile.Role.MEMBER, write_only=True)
    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "email", "password", "role"]
    def create(self, validated_data):
        role = validated_data.pop("role")
        user = User.objects.create_user(**validated_data)
        UserProfile.objects.update_or_create(user=user, defaults={"role": role})
        return user


class SimpleModelSerializer(serializers.ModelSerializer):
    class Meta:
        fields = "__all__"


class AuthorSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = Author
class PublisherSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = Publisher
class CategorySerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = Category
class BranchSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = Branch


class BookSerializer(serializers.ModelSerializer):
    available_copies = serializers.IntegerField(read_only=True)
    class Meta:
        model = Book
        fields = "__all__"


class BookCopySerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = BookCopy
class BorrowSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = BorrowTransaction
class ReservationSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = Reservation
class FineSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = Fine
class FinePaymentSerializer(SimpleModelSerializer):
    class Meta(SimpleModelSerializer.Meta): model = FinePayment
