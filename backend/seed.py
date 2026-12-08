import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from tracker.models import Usuario, Ambiente, EscenarioMaestro, Ejecucion, ResultadoPrueba

# 1. Usuarios base (uno por cada rol RBAC)
usuarios_data = [
    ("lider@smoketest.cl", "lider_qa", "Carlos Mendoza", "Líder", "Admin123!", True, True),
    ("tester@smoketest.cl", "tester_qa", "Ana Silva", "Tester", "Tester123!", False, False),
    ("jefatura@smoketest.cl", "jefatura_qa", "Roberto Díaz", "Jefatura", "Jefatura123!", False, False),
]

usuarios = {}
for email, username, nombre, rol, password, is_staff, is_superuser in usuarios_data:
    user, created = Usuario.objects.get_or_create(
        email=email,
        defaults={
            "username": username,
            "nombre": nombre,
            "rol": rol,
            "is_staff": is_staff,
            "is_superuser": is_superuser,
        },
    )
    if created:
        user.set_password(password)
        user.save()
    usuarios[rol] = user

# 2. Ambientes
ambientes = {}
for nombre_amb in ["QA", "Pre-Producción", "Producción"]:
    amb, _ = Ambiente.objects.get_or_create(nombre=nombre_amb)
    ambientes[nombre_amb] = amb

# 3. Catálogo de Escenarios Maestros
escenarios_data = [
    ("SMK-001", "Autenticación", "Inicio de sesión con credenciales válidas", "BLOCKER"),
    ("SMK-002", "Dashboard", "Carga de métricas y KPIs principales", "CRITICAL"),
    ("SMK-003", "Pagos", "Procesamiento de transacción de prueba", "BLOCKER"),
    ("SMK-004", "Reportes", "Exportación de reporte en formato CSV/PDF", "MAJOR"),
    ("SMK-005", "Perfil", "Actualización de datos básicos del usuario", "MINOR"),
]

escenarios = []
for codigo, modulo, escenario, severidad in escenarios_data:
    esc, _ = EscenarioMaestro.objects.get_or_create(
        codigo=codigo,
        defaults={"modulo": modulo, "escenario": escenario, "severidad": severidad},
    )
    escenarios.append(esc)

# 4. Ejecución inicial en QA con los escenarios cargados
ejecucion_qa, _ = Ejecucion.objects.get_or_create(
    ambiente=ambientes["QA"],
    numero=1,
    defaults={"estado": "En curso"},
)

for esc in escenarios:
    ResultadoPrueba.objects.get_or_create(
        ejecucion=ejecucion_qa,
        codigo_caso=esc.codigo,
        defaults={
            "escenario_maestro": esc,
            "modulo": esc.modulo,
            "escenario": esc.escenario,
            "severidad": esc.severidad,
            "tester": usuarios["Tester"],
            "estado": "Pendiente",
        },
    )

print("Datos iniciales cargados correctamente.")