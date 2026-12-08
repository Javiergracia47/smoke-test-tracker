from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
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


@admin.register(Usuario)
class UsuarioAdmin(UserAdmin):
    list_display = ("email", "nombre", "rol", "is_active", "is_staff")
    list_filter = ("rol", "is_active")
    search_fields = ("email", "nombre")
    ordering = ("email",)
    fieldsets = UserAdmin.fieldsets + (
        ("Datos Smoke Test", {"fields": ("nombre", "rol")}),
    )


@admin.register(Ambiente)
class AmbienteAdmin(admin.ModelAdmin):
    list_display = ("id", "nombre", "creado_en")


@admin.register(Ejecucion)
class EjecucionAdmin(admin.ModelAdmin):
    list_display = ("id", "ambiente", "numero", "estado", "inicio", "fin")
    list_filter = ("ambiente", "estado")


@admin.register(EscenarioMaestro)
class EscenarioMaestroAdmin(admin.ModelAdmin):
    list_display = ("codigo", "modulo", "severidad", "activo")
    list_filter = ("severidad", "activo", "modulo")
    search_fields = ("codigo", "modulo", "escenario")


@admin.register(ResultadoPrueba)
class ResultadoPruebaAdmin(admin.ModelAdmin):
    list_display = ("codigo_caso", "ejecucion", "modulo", "severidad", "tester", "estado")
    list_filter = ("estado", "severidad", "ejecucion")
    search_fields = ("codigo_caso", "escenario", "ticket")


@admin.register(Evidencia)
class EvidenciaAdmin(admin.ModelAdmin):
    list_display = ("nombre_original", "resultado", "subido_por", "subido_en")


@admin.register(HistorialAuditoria)
class HistorialAuditoriaAdmin(admin.ModelAdmin):
    list_display = ("codigo_caso", "estado_anterior", "estado_nuevo", "actor", "fecha")
    list_filter = ("estado_nuevo", "ejecucion")


@admin.register(Notificacion)
class NotificacionAdmin(admin.ModelAdmin):
    list_display = ("usuario", "auditoria", "leida", "creada_en")
    list_filter = ("leida",)