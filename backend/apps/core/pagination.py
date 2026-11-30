from rest_framework.pagination import PageNumberPagination


class LibraryPageNumberPagination(PageNumberPagination):
    """Bounded, client-selectable pagination for collection endpoints."""

    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100
