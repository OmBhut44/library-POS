import logging

from django.db import DatabaseError, connections
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField(read_only=True)


class HealthCheckView(APIView):
    """Minimal readiness endpoint; it intentionally reveals no infrastructure details."""

    authentication_classes: list = []
    permission_classes: list = []
    serializer_class = HealthSerializer

    def get(self, request):
        try:
            connections["default"].ensure_connection()
        except DatabaseError:
            logger.warning("Health check failed because the database is unavailable.")
            return Response({"status": "unavailable"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"status": "ok"})
