from rest_framework.permissions import BasePermission


STAFF_ROLES = {"super_admin", "library_admin", "librarian"}
ADMIN_ROLES = {"super_admin", "library_admin"}


def role_of(user) -> str:
    return getattr(getattr(user, "library_profile", None), "role", "member")


class IsLibraryStaff(BasePermission):
    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated and (request.user.is_superuser or role_of(request.user) in STAFF_ROLES))


class IsLibraryAdmin(BasePermission):
    def has_permission(self, request, view) -> bool:
        return bool(request.user and request.user.is_authenticated and (request.user.is_superuser or role_of(request.user) in ADMIN_ROLES))
