import time
import threading
import requests

URL_LOGIN = "http://127.0.0.1:8000/api/auth/login/"
URL_RESULTADOS = "http://127.0.0.1:8000/api/resultados/"
TOTAL_USUARIOS = 50

exitosas = 0
errores = 0
tiempos = []

# 1. Iniciamos sesión una vez para obtener el token JWT
resp_login = requests.post(URL_LOGIN, json={"email": "lider@smoketest.cl", "password": "123456"})
token = resp_login.json()["access"]
headers = {"Authorization": f"Bearer {token}"}

# 2. Función que ejecutará cada usuario simulado
def consultar_api():
    global exitosas, errores
    inicio = time.time()
    try:
        resp = requests.get(URL_RESULTADOS, headers=headers, timeout=10)
        duracion_ms = (time.time() - inicio) * 1000
        if resp.status_code == 200:
            exitosas += 1
            tiempos.append(duracion_ms)
        else:
            errores += 1
    except Exception:
        errores += 1

# 3. Creamos y lanzamos 50 hilos al mismo tiempo
hilos = []
inicio_total = time.time()

for i in range(TOTAL_USUARIOS):
    hilo = threading.Thread(target=consultar_api)
    hilos.append(hilo)
    hilo.start()

# Esperamos a que todos terminen
for hilo in hilos:
    hilo.join()

tiempo_total = (time.time() - inicio_total) * 1000

# 4. Mostramos el resumen
print(f"=== Prueba de Estrés ({TOTAL_USUARIOS} usuarios simultáneos) ===")
print(f"Exitosas (HTTP 200): {exitosas}/{TOTAL_USUARIOS}")
print(f"Errores / Timeouts : {errores}")
if tiempos:
    print(f"Tiempo mínimo      : {min(tiempos):.1f} ms")
    print(f"Tiempo promedio    : {sum(tiempos) / len(tiempos):.1f} ms")
    print(f"Tiempo máximo      : {max(tiempos):.1f} ms")
print(f"Tiempo total       : {tiempo_total:.1f} ms")