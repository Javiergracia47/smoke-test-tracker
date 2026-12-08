import os
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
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


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = {
            "id": self.user.id,
            "nombre": self.user.nombre,
            "email": self.user.email,
            "rol": self.user.rol,
        }
        return data


class UsuarioSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    username = serializers.CharField(required=False, allow_blank=True)

    class Meta:
        model = Usuario
        fields = ["id", "username", "nombre", "email", "rol", "is_active", "password"]

    def create(self, validated_data):
        password = validated_data.pop("password")
        if not validated_data.get("username"):
            validated_data["username"] = validated_data["email"]
        usuario = Usuario(**validated_data)
        usuario.set_password(password)
        usuario.save()
        return usuario


class AmbienteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Ambiente
        fields = ["id", "nombre", "creado_en"]


class EscenarioMaestroSerializer(serializers.ModelSerializer):
    class Meta:
        model = EscenarioMaestro
        fields = ["id", "codigo", "modulo", "escenario", "severidad", "activo"]


class EvidenciaSerializer(serializers.ModelSerializer):
    subido_por_nombre = serializers.CharField(source="subido_por.nombre", read_only=True)

    class Meta:
        model = Evidencia
        fields = [
            "id",
            "resultado",
            "archivo",
            "nombre_original",
            "tamano_bytes",
            "subido_por",
            "subido_por_nombre",
            "subido_en",
        ]
        read_only_fields = ["nombre_original", "tamano_bytes", "subido_por", "subido_en"]

    def validate_archivo(self, archivo):
        extensiones_permitidas = {".png", ".jpg", ".jpeg", ".pdf"}
        max_mb = 5
        ext = os.path.splitext(archivo.name)[1].lower()
        if ext not in extensiones_permitidas:
            raise serializers.ValidationError(
                "Formato no permitido. Usa únicamente PNG, JPG o PDF."
            )
        if archivo.size > max_mb * 1024 * 1024:
            raise serializers.ValidationError(f"El archivo supera el límite de {max_mb} MB.")
        return archivo

    def create(self, validated_data):
        archivo = validated_data["archivo"]
        validated_data["nombre_original"] = archivo.name
        validated_data["tamano_bytes"] = archivo.size
        return super().create(validated_data)


class ResultadoPruebaSerializer(serializers.ModelSerializer):
    tester_nombre = serializers.CharField(source="tester.nombre", read_only=True)
    evidencias = EvidenciaSerializer(many=True, read_only=True)

    class Meta:
        model = ResultadoPrueba
        fields = [
            "id",
            "ejecucion",
            "escenario_maestro",
            "codigo_caso",
            "modulo",
            "escenario",
            "severidad",
            "tester",
            "tester_nombre",
            "estado",
            "comentarios",
            "ticket",
            "fecha_ejecucion",
            "evidencias",
        ]


class EjecucionSerializer(serializers.ModelSerializer):
    ambiente_nombre = serializers.CharField(source="ambiente.nombre", read_only=True)
    total_casos = serializers.IntegerField(source="resultados.count", read_only=True)

    class Meta:
        model = Ejecucion
        fields = [
            "id",
            "ambiente",
            "ambiente_nombre",
            "numero",
            "inicio",
            "fin",
            "estado",
            "total_casos",
        ]
        read_only_fields = ["numero", "inicio"]


class HistorialAuditoriaSerializer(serializers.ModelSerializer):
    actor_nombre = serializers.CharField(source="actor.nombre", read_only=True)

    class Meta:
        model = HistorialAuditoria
        fields = [
            "id",
            "ejecucion",
            "codigo_caso",
            "estado_anterior",
            "estado_nuevo",
            "tester",
            "actor",
            "actor_nombre",
            "comentarios",
            "ticket",
            "evidencia_nombre",
            "fecha",
        ]


class NotificacionSerializer(serializers.ModelSerializer):
    auditoria = HistorialAuditoriaSerializer(read_only=True)

    class Meta:
        model = Notificacion
        fields = ["id", "usuario", "auditoria", "leida", "creada_en"]