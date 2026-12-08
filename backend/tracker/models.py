
from django.contrib.auth.models import AbstractUser
from django.db import models


class Usuario(AbstractUser):
    ROLES = [
        ("Líder", "Líder"),
        ("Tester", "Tester"),
        ("Jefatura", "Jefatura"),
    ]

    nombre = models.CharField(max_length=120)
    email = models.EmailField(max_length=150, unique=True)
    rol = models.CharField(max_length=20, choices=ROLES, default="Tester")

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username", "nombre"]

    def __str__(self):
        return f"{self.nombre} ({self.rol})"


class Ambiente(models.Model):
    nombre = models.CharField(max_length=80, unique=True)
    creado_en = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.nombre


class Ejecucion(models.Model):
    ESTADOS = [
        ("En curso", "En curso"),
        ("Finalizado", "Finalizado"),
    ]

    ambiente = models.ForeignKey(Ambiente, on_delete=models.CASCADE, related_name="ejecuciones")
    numero = models.PositiveIntegerField()
    inicio = models.DateField(auto_now_add=True)
    fin = models.DateField(null=True, blank=True)
    estado = models.CharField(max_length=20, choices=ESTADOS, default="En curso")

    class Meta:
        unique_together = ("ambiente", "numero")
        ordering = ["-numero"]

    def __str__(self):
        return f"{self.ambiente.nombre} - Ejecución #{self.numero} ({self.estado})"


class EscenarioMaestro(models.Model):
    SEVERIDADES = [
        ("BLOCKER", "BLOCKER"),
        ("CRITICAL", "CRITICAL"),
        ("MAJOR", "MAJOR"),
        ("MINOR", "MINOR"),
    ]

    codigo = models.CharField(max_length=50, unique=True)
    modulo = models.CharField(max_length=100)
    escenario = models.CharField(max_length=255)
    severidad = models.CharField(max_length=20, choices=SEVERIDADES, default="BLOCKER")
    activo = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.codigo} - {self.modulo}"


class ResultadoPrueba(models.Model):
    ESTADOS = [
        ("Pendiente", "Pendiente"),
        ("OK", "OK"),
        ("Fallido", "Fallido"),
        ("Bloqueado", "Bloqueado"),
    ]

    ejecucion = models.ForeignKey(Ejecucion, on_delete=models.CASCADE, related_name="resultados")
    escenario_maestro = models.ForeignKey(
        EscenarioMaestro, on_delete=models.SET_NULL, null=True, blank=True, related_name="instancias"
    )
    codigo_caso = models.CharField(max_length=50)
    modulo = models.CharField(max_length=100)
    escenario = models.CharField(max_length=255)
    severidad = models.CharField(max_length=20, choices=EscenarioMaestro.SEVERIDADES, default="BLOCKER")
    tester = models.ForeignKey(
        Usuario, on_delete=models.SET_NULL, null=True, blank=True, related_name="casos_asignados"
    )
    estado = models.CharField(max_length=20, choices=ESTADOS, default="Pendiente")
    comentarios = models.TextField(blank=True)
    ticket = models.CharField(max_length=60, blank=True)
    fecha_ejecucion = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ("ejecucion", "codigo_caso")

    def __str__(self):
        return f"{self.codigo_caso} ({self.estado})"


class Evidencia(models.Model):
    resultado = models.ForeignKey(ResultadoPrueba, on_delete=models.CASCADE, related_name="evidencias")
    archivo = models.FileField(upload_to="evidencias/%Y/%m/")
    nombre_original = models.CharField(max_length=200)
    tamano_bytes = models.PositiveIntegerField(default=0)
    subido_por = models.ForeignKey(Usuario, on_delete=models.SET_NULL, null=True, blank=True)
    subido_en = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.nombre_original


class HistorialAuditoria(models.Model):
    ejecucion = models.ForeignKey(Ejecucion, on_delete=models.CASCADE, related_name="auditorias")
    codigo_caso = models.CharField(max_length=50)
    estado_anterior = models.CharField(max_length=20, blank=True)
    estado_nuevo = models.CharField(max_length=20)
    tester = models.CharField(max_length=120, blank=True)
    actor = models.ForeignKey(Usuario, on_delete=models.SET_NULL, null=True, blank=True)
    comentarios = models.TextField(blank=True)
    ticket = models.CharField(max_length=60, blank=True)
    evidencia_nombre = models.CharField(max_length=200, blank=True)
    fecha = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-fecha"]

    def __str__(self):
        return f"{self.codigo_caso}: {self.estado_anterior} -> {self.estado_nuevo}"


class Notificacion(models.Model):
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name="notificaciones")
    auditoria = models.ForeignKey(HistorialAuditoria, on_delete=models.CASCADE, related_name="notificaciones")
    leida = models.BooleanField(default=False)
    creada_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-creada_en"]

    def __str__(self):
        return f"Alerta para {self.usuario.nombre} ({'Leída' if self.leida else 'Sin leer'})"