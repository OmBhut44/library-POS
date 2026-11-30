from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from apps.library import views

router = DefaultRouter()
router.register("authors", views.AuthorViewSet)
router.register("publishers", views.PublisherViewSet)
router.register("categories", views.CategoryViewSet)
router.register("branches", views.BranchViewSet)
router.register("books", views.BookViewSet, basename="book")
router.register("copies", views.BookCopyViewSet, basename="copy")
router.register("loans", views.BorrowViewSet, basename="loan")
router.register("reservations", views.ReservationViewSet, basename="reservation")
router.register("fines", views.FineViewSet, basename="fine")
router.register("users", views.UserViewSet, basename="user")

urlpatterns = [
    path("auth/login/", views.LoginView.as_view()), path("auth/login/refresh/", TokenRefreshView.as_view()), path("auth/logout/", views.LogoutView.as_view()), path("auth/me/", views.MeView.as_view()),
    path("dashboard/", views.DashboardView.as_view()), path("", include(router.urls)),
]
