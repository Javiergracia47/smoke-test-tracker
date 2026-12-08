from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    UsuarioViewSet,
    AmbienteViewSet,
    EscenarioMaestroViewSet,
    EjecucionViewSet,
    ResultadoPruebaViewSet,
    EvidenciaViewSet,
    HistorialAuditoriaViewSet,
    NotificacionViewSet,
)

router = DefaultRouter()
router.register(r"usuarios", UsuarioViewSet, basename="usuario")
router.register(r"ambientes", AmbienteViewSet, basename="ambiente")
router.register(r"escenarios", EscenarioMaestroViewSet, basename="escenario")
router.register(r"ejecuciones", EjecucionViewSet, basename="ejecucion")
router.register(r"resultados", ResultadoPruebaViewSet, basename="resultado")
router.register(r"evidencias", EvidenciaViewSet, basename="evidencia")
router.register(r"auditoria", HistorialAuditoriaViewSet, basename="auditoria")
router.register(r"notificaciones", NotificacionViewSet, basename="notificacion")

urlpatterns = [
    path("", include(router.urls)),
]