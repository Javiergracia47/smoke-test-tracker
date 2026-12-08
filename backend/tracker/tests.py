from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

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
from .serializers import EvidenciaSerializer
from .views import (
    AmbienteViewSet,
    EjecucionViewSet,
    ResultadoPruebaViewSet,
    EvidenciaViewSet,
    HistorialAuditoriaViewSet,
    UsuarioViewSet,
)


class SmokeTestTrackerTests(TestCase):
    # setUp se ejecuta antes de cada prueba para crear datos base
    def setUp(self):
        self.factory = APIRequestFactory()

        # 1. Creamos los 3 roles
        self.lider = Usuario.objects.create_user(
            username="lider@test.cl",
            email="lider@test.cl",
            nombre="Carlos Líder",
            rol="Líder",
            password="Password123",
        )
        self.tester = Usuario.objects.create_user(
            username="tester@test.cl",
            email="tester@test.cl",
            nombre="Ana Tester",
            rol="Tester",
            password="Password123",
        )
        self.jefatura = Usuario.objects.create_user(
            username="jefe@test.cl",
            email="jefe@test.cl",
            nombre="Luis Jefatura",
            rol="Jefatura",
            password="Password123",
        )

        # 2. Creamos un ambiente, un escenario, una ejecución y un caso
        self.ambiente = Ambiente.objects.create(nombre="QA")
        self.escenario = EscenarioMaestro.objects.create(
            codigo="1001",
            modulo="Login",
            escenario="Inicio de sesión válido",
            severidad="BLOCKER",
            activo=True,
        )
        self.ejecucion = Ejecucion.objects.create(
            ambiente=self.ambiente,
            numero=1,
            estado="En curso",
        )
        self.resultado = ResultadoPrueba.objects.create(
            ejecucion=self.ejecucion,
            escenario_maestro=self.escenario,
            codigo_caso="1001",
            modulo="Login",
            escenario="Inicio de sesión válido",
            severidad="BLOCKER",
            estado="Pendiente",
        )

    # 1. Verifica que la contraseña se guarde encriptada (no en texto plano)
    def test_u01_password_encriptada(self):
        self.assertNotEqual(self.lider.password, "Password123")
        self.assertTrue(self.lider.check_password("Password123"))

    # 2. Verifica que se rechace un archivo peligroso (.exe)
    def test_u02_rechaza_archivo_exe(self):
        archivo = SimpleUploadedFile("virus.exe", b"12345")
        s = EvidenciaSerializer(data={"resultado": self.resultado.id, "archivo": archivo})
        self.assertFalse(s.is_valid())

    # 3. Verifica el límite de peso (rechaza un archivo de 6 MB)
    def test_u03_rechaza_archivo_mayor_5mb(self):
        archivo = SimpleUploadedFile("grande.png", b"a" * 6000000)
        s = EvidenciaSerializer(data={"resultado": self.resultado.id, "archivo": archivo})
        self.assertFalse(s.is_valid())

    # 4. Verifica que sí acepte archivos PNG y PDF livianos
    def test_u04_acepta_png_y_pdf(self):
        png = SimpleUploadedFile("foto.png", b"12345")
        pdf = SimpleUploadedFile("acta.pdf", b"12345")

        s1 = EvidenciaSerializer(data={"resultado": self.resultado.id, "archivo": png})
        s2 = EvidenciaSerializer(data={"resultado": self.resultado.id, "archivo": pdf})

        self.assertTrue(s1.is_valid())
        self.assertTrue(s2.is_valid())

    # 5. Verifica que no se pueda repetir el mismo código de caso en una ejecución
    def test_u05_no_permite_caso_duplicado(self):
        with self.assertRaises(IntegrityError):
            ResultadoPrueba.objects.create(
                ejecucion=self.ejecucion,
                codigo_caso="1001",
                modulo="Login",
                escenario="Caso repetido",
                severidad="MAJOR",
            )

    # 6. Verifica que Jefatura solo pueda leer (200) y reciba 403 al intentar editar
    def test_i01_jefatura_solo_lectura(self):
        vista_auditoria = HistorialAuditoriaViewSet.as_view({"get": "list"})
        req_get = self.factory.get("/auditoria/")
        force_authenticate(req_get, user=self.jefatura)
        self.assertEqual(vista_auditoria(req_get).status_code, 200)

        vista_ambiente = AmbienteViewSet.as_view({"post": "create"})
        req_post = self.factory.post("/ambientes/", {"nombre": "PROD"})
        force_authenticate(req_post, user=self.jefatura)
        self.assertEqual(vista_ambiente(req_post).status_code, 403)

        vista_resultado = ResultadoPruebaViewSet.as_view({"patch": "partial_update"})
        req_patch = self.factory.patch(f"/resultados/{self.resultado.id}/", {"estado": "OK"})
        force_authenticate(req_patch, user=self.jefatura)
        self.assertEqual(vista_resultado(req_patch, pk=self.resultado.id).status_code, 403)

    # 7. Verifica que Tester reciba 403 si intenta crear ambientes o usuarios
    def test_i02_tester_no_crea_ambientes_ni_usuarios(self):
        vista_ambiente = AmbienteViewSet.as_view({"post": "create"})
        req_amb = self.factory.post("/ambientes/", {"nombre": "DEV"})
        force_authenticate(req_amb, user=self.tester)
        self.assertEqual(vista_ambiente(req_amb).status_code, 403)

        vista_usuario = UsuarioViewSet.as_view({"post": "create"})
        datos_user = {
            "nombre": "Nuevo",
            "email": "nuevo@test.cl",
            "rol": "Tester",
            "password": "Password123",
        }
        req_usr = self.factory.post("/usuarios/", datos_user)
        force_authenticate(req_usr, user=self.tester)
        self.assertEqual(vista_usuario(req_usr).status_code, 403)

    # 8. Verifica el flujo completo: marcar Fallido + subir evidencia + auditoría + alertas
    def test_i03_fallido_evidencia_auditoria_y_alertas(self):
        vista_res = ResultadoPruebaViewSet.as_view({"patch": "partial_update"})
        req_patch = self.factory.patch(
            f"/resultados/{self.resultado.id}/",
            {
                "tester": self.tester.id,
                "estado": "Fallido",
                "comentarios": "Error 500 al iniciar sesión",
                "ticket": "BUG-404",
            },
        )
        force_authenticate(req_patch, user=self.tester)
        self.assertEqual(vista_res(req_patch, pk=self.resultado.id).status_code, 200)

        vista_ev = EvidenciaViewSet.as_view({"post": "create"})
        archivo = SimpleUploadedFile("error_500.png", b"12345")
        req_ev = self.factory.post("/evidencias/", {"resultado": self.resultado.id, "archivo": archivo})
        force_authenticate(req_ev, user=self.tester)
        resp_ev = vista_ev(req_ev)
        self.assertEqual(resp_ev.status_code, 201)

        # Revisamos que se guardó en auditoría y generó alertas para Líder y Jefatura
        log = HistorialAuditoria.objects.first()
        self.assertEqual(log.estado_nuevo, "Fallido")
        self.assertEqual(log.evidencia_nombre, "error_500.png")
        self.assertEqual(Notificacion.objects.filter(auditoria=log).count(), 2)

        # Borramos el archivo de prueba del disco para no dejar basura
        Evidencia.objects.get(id=resp_ev.data["id"]).archivo.delete(save=False)

    # 9. Verifica que copiar ejecución anterior deje los casos en Pendiente y sin tester
    def test_i04_copiar_ejecucion_anterior(self):
        self.resultado.estado = "OK"
        self.resultado.tester = self.tester
        self.resultado.save()

        vista_ej = EjecucionViewSet.as_view({"post": "create"})
        req = self.factory.post("/ejecuciones/", {"ambiente": self.ambiente.id, "origen": "anterior"})
        force_authenticate(req, user=self.lider)
        resp = vista_ej(req)
        self.assertEqual(resp.status_code, 201)

        nueva_ej = Ejecucion.objects.get(id=resp.data["id"])
        caso_copiado = ResultadoPrueba.objects.get(ejecucion=nueva_ej, codigo_caso="1001")
        self.assertEqual(nueva_ej.numero, 2)
        self.assertEqual(caso_copiado.estado, "Pendiente")
        self.assertIsNone(caso_copiado.tester)

    # 10. Verifica que una ejecución finalizada no deje editar sus casos
    def test_i05_ejecucion_finalizada_bloquea_edicion(self):
        vista_fin = EjecucionViewSet.as_view({"post": "finalizar"})
        req_fin = self.factory.post(f"/ejecuciones/{self.ejecucion.id}/finalizar/")
        force_authenticate(req_fin, user=self.lider)
        self.assertEqual(vista_fin(req_fin, pk=self.ejecucion.id).status_code, 200)

        vista_res = ResultadoPruebaViewSet.as_view({"patch": "partial_update"})
        req_edit = self.factory.patch(f"/resultados/{self.resultado.id}/", {"estado": "OK"})
        force_authenticate(req_edit, user=self.lider)
        self.assertEqual(vista_res(req_edit, pk=self.resultado.id).status_code, 400)