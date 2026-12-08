from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated, SAFE_METHODS
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import (
    Usuario,
    Ambiente,
    Ejecucion,
    EscenarioMaestro,
    ResultadoPrueba,
    Evidencia,
    HistorialAuditoria,
    Notificacion,
)
from .permissions import EsLider, EsLiderOTester, SoloLiderEdita
from .serializers import (
    CustomTokenObtainPairSerializer,
    UsuarioSerializer,
    AmbienteSerializer,
    EjecucionSerializer,
    EscenarioMaestroSerializer,
    ResultadoPruebaSerializer,
    EvidenciaSerializer,
    HistorialAuditoriaSerializer,
    NotificacionSerializer,
)


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class UsuarioViewSet(viewsets.ModelViewSet):
    queryset = Usuario.objects.all().order_by("nombre")
    serializer_class = UsuarioSerializer
    permission_classes = [SoloLiderEdita]

    @action(detail=False, methods=["get"], permission_classes=[IsAuthenticated])
    def me(self, request):
        return Response(self.get_serializer(request.user).data)


class AmbienteViewSet(viewsets.ModelViewSet):
    queryset = Ambiente.objects.all().order_by("id")
    serializer_class = AmbienteSerializer
    permission_classes = [SoloLiderEdita]


class EscenarioMaestroViewSet(viewsets.ModelViewSet):
    queryset = EscenarioMaestro.objects.all().order_by("codigo")
    serializer_class = EscenarioMaestroSerializer
    permission_classes = [SoloLiderEdita]


class EjecucionViewSet(viewsets.ModelViewSet):
    queryset = Ejecucion.objects.select_related("ambiente").all()
    serializer_class = EjecucionSerializer
    permission_classes = [SoloLiderEdita]

    def get_queryset(self):
        qs = super().get_queryset()
        ambiente_id = self.request.query_params.get("ambiente")
        if ambiente_id:
            qs = qs.filter(ambiente_id=ambiente_id)
        return qs

    def perform_create(self, serializer):
        ambiente = serializer.validated_data["ambiente"]
        ultima = Ejecucion.objects.filter(ambiente=ambiente).order_by("-numero").first()
        siguiente_numero = (ultima.numero + 1) if ultima else 1
        ejecucion = serializer.save(numero=siguiente_numero, estado="En curso")

        origen = self.request.data.get("origen")
        if not origen:
            importar = self.request.data.get("importar_catalogo", True)
            origen = "catalogo" if importar else "vacia"

        if origen == "anterior" and ultima:
            casos_anteriores = ResultadoPrueba.objects.filter(ejecucion=ultima)
            resultados = [
                ResultadoPrueba(
                    ejecucion=ejecucion,
                    escenario_maestro=caso.escenario_maestro,
                    codigo_caso=caso.codigo_caso,
                    modulo=caso.modulo,
                    escenario=caso.escenario,
                    severidad=caso.severidad,
                    estado="Pendiente",
                )
                for caso in casos_anteriores
            ]
            ResultadoPrueba.objects.bulk_create(resultados)
        elif origen == "catalogo":
            escenarios_activos = EscenarioMaestro.objects.filter(activo=True)
            resultados = [
                ResultadoPrueba(
                    ejecucion=ejecucion,
                    escenario_maestro=esc,
                    codigo_caso=esc.codigo,
                    modulo=esc.modulo,
                    escenario=esc.escenario,
                    severidad=esc.severidad,
                    estado="Pendiente",
                )
                for esc in escenarios_activos
            ]
            ResultadoPrueba.objects.bulk_create(resultados)

    @action(detail=True, methods=["post"], permission_classes=[EsLider])
    def finalizar(self, request, pk=None):
        ejecucion = self.get_object()
        if ejecucion.estado == "Finalizado":
            return Response(
                {"detail": "La ejecución ya está finalizada."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ejecucion.estado = "Finalizado"
        ejecucion.fin = timezone.localdate()
        ejecucion.save()
        return Response(self.get_serializer(ejecucion).data)


class ResultadoPruebaViewSet(viewsets.ModelViewSet):
    queryset = ResultadoPrueba.objects.select_related("ejecucion", "tester").prefetch_related("evidencias").all()
    serializer_class = ResultadoPruebaSerializer

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsAuthenticated()]
        return [EsLiderOTester()]

    def get_queryset(self):
        qs = super().get_queryset()
        ejecucion_id = self.request.query_params.get("ejecucion")
        if ejecucion_id:
            qs = qs.filter(ejecucion_id=ejecucion_id)
        return qs

    def _notificar(self, auditoria):
        destinatarios = Usuario.objects.filter(rol__in=["Líder", "Jefatura"], is_active=True)
        Notificacion.objects.bulk_create(
            [Notificacion(usuario=u, auditoria=auditoria) for u in destinatarios]
        )

    def perform_create(self, serializer):
        if serializer.validated_data["ejecucion"].estado == "Finalizado":
            raise ValidationError("No se pueden agregar casos a una ejecución finalizada.")
        resultado = serializer.save()
        auditoria = HistorialAuditoria.objects.create(
            ejecucion=resultado.ejecucion,
            codigo_caso=resultado.codigo_caso,
            estado_anterior="",
            estado_nuevo=resultado.estado,
            tester=resultado.tester.nombre if resultado.tester else "",
            actor=self.request.user,
            comentarios="Creó el caso de prueba",
            ticket=resultado.ticket,
        )
        self._notificar(auditoria)

    def perform_update(self, serializer):
        instancia_previa = self.get_object()
        if instancia_previa.ejecucion.estado == "Finalizado":
            raise ValidationError("No se pueden editar casos de una ejecución finalizada.")
        estado_anterior = instancia_previa.estado
        resultado = serializer.save(fecha_ejecucion=timezone.now())

        auditoria = HistorialAuditoria.objects.create(
            ejecucion=resultado.ejecucion,
            codigo_caso=resultado.codigo_caso,
            estado_anterior=estado_anterior,
            estado_nuevo=resultado.estado,
            tester=resultado.tester.nombre if resultado.tester else "",
            actor=self.request.user,
            comentarios=resultado.comentarios or "Editó el caso de prueba",
            ticket=resultado.ticket,
        )
        self._notificar(auditoria)

    def perform_destroy(self, instance):
        if instance.ejecucion.estado == "Finalizado":
            raise ValidationError("No se pueden eliminar casos de una ejecución finalizada.")
        auditoria = HistorialAuditoria.objects.create(
            ejecucion=instance.ejecucion,
            codigo_caso=instance.codigo_caso,
            estado_anterior=instance.estado,
            estado_nuevo="Eliminado",
            tester=instance.tester.nombre if instance.tester else "",
            actor=self.request.user,
            comentarios="Eliminó el caso de prueba",
            ticket=instance.ticket,
        )
        self._notificar(auditoria)
        instance.delete()


class EvidenciaViewSet(viewsets.ModelViewSet):
    queryset = Evidencia.objects.select_related("resultado", "subido_por").all()
    serializer_class = EvidenciaSerializer

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsAuthenticated()]
        return [EsLiderOTester()]

    def perform_create(self, serializer):
        if serializer.validated_data["resultado"].ejecucion.estado == "Finalizado":
            raise ValidationError("No se pueden subir evidencias a una ejecución finalizada.")
        evidencia = serializer.save(subido_por=self.request.user)
        ultimo_log = (
            HistorialAuditoria.objects.filter(
                ejecucion=evidencia.resultado.ejecucion,
                codigo_caso=evidencia.resultado.codigo_caso,
            )
            .order_by("-id")
            .first()
        )
        if ultimo_log and not ultimo_log.evidencia_nombre:
            ultimo_log.evidencia_nombre = evidencia.nombre_original
            ultimo_log.save(update_fields=["evidencia_nombre"])


class HistorialAuditoriaViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = HistorialAuditoria.objects.select_related("ejecucion", "actor").all()
    serializer_class = HistorialAuditoriaSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = super().get_queryset()
        ejecucion_id = self.request.query_params.get("ejecucion")
        if ejecucion_id:
            qs = qs.filter(ejecucion_id=ejecucion_id)
        return qs


class NotificacionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificacionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Notificacion.objects.select_related("auditoria").filter(usuario=self.request.user)

    @action(detail=True, methods=["post"])
    def marcar_leida(self, request, pk=None):
        notificacion = self.get_object()
        notificacion.leida = True
        notificacion.save()
        return Response(self.get_serializer(notificacion).data)

    @action(detail=False, methods=["post"])
    def marcar_todas_leidas(self, request):
        self.get_queryset().filter(leida=False).update(leida=True)
        return Response({"status": "Todas las notificaciones marcadas como leídas."})