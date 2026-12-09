Smoke Test Tracker

Aplicación web para gestionar pruebas de humo (smoke tests) de un equipo QA: ejecuciones por ambiente, resultados por caso, evidencias adjuntas e historial de auditoría.

Proyecto de la Unidad 3 de Proyecto Integrado.

Tecnologías
Backend: Django + Django REST Framework, autenticación con JWT (SimpleJWT)
Frontend: React con Vite
Base de datos: MySQL (XAMPP + phpMyAdmin)
Perfiles de usuario
Perfil	Acceso
Líder QA	Todas las pantallas, gestión de usuarios y casos
Tester	Dashboard, Mi avance, Grilla, actualización de sus casos
Jefatura	Dashboard, Grilla de solo lectura e Historial de auditoría
Requisitos previos
XAMPP (MySQL y Apache)
Python 3.12 o superior (requisito de Django 6.1)
Node.js 18 o superior (con npm)
Git
Instalación

Seguir el orden: primero la base de datos, luego el backend y finalmente el frontend.

Paso 1: Base de datos (XAMPP)
Abrir el Panel de Control de XAMPP.
Iniciar los servicios Apache y MySQL (deben quedar en verde).
Entrar a http://localhost/phpmyadmin
Crear la base de datos smoke_test_tracker con cotejamiento utf8mb4_unicode_ci. Las tablas se crean después, automáticamente, con las migraciones de Django (Paso 2).
Paso 2: Backend (Django)
Abrir una terminal en la carpeta backend.
Crear y activar el entorno virtual:
python -m venv venv
.\venv\Scripts\activate
Instalar las dependencias:
pip install -r requirements.txt
Crear el archivo .env a partir del ejemplo:
copy .env.example .env

Luego abrir .env y reemplazar SECRET_KEY por una clave propia. Se puede generar con:

python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"

Variables disponibles:

Variable	Descripción	Valor de ejemplo
SECRET_KEY	Clave secreta de Django	(generar una propia)
DEBUG	Modo desarrollo	True
DB_NAME	Nombre de la base de datos	smoke_test_tracker
DB_USER	Usuario de MySQL	root
DB_PASSWORD	Contraseña de MySQL	(vacía en XAMPP)
DB_HOST	Servidor de MySQL	127.0.0.1
DB_PORT	Puerto de MySQL	3306

El archivo .env no se sube al repositorio (está en .gitignore).

Aplicar las migraciones y cargar los datos iniciales (usuarios de prueba, ambientes y casos):
python manage.py migrate
python seed.py
Levantar el servidor:
python manage.py runserver
Verificar que el servidor quede corriendo en http://127.0.0.1:8000/

Usuarios de prueba creados por seed.py (solo para desarrollo):

Perfil	Correo	Contraseña
Líder QA	lider@smoketest.cl	Admin123!
Tester	tester@smoketest.cl	Tester123!
Jefatura	jefatura@smoketest.cl	Jefatura123!
Paso 3: Frontend (React / Vite)
Abrir una segunda terminal en la carpeta frontend.
Instalar los paquetes:
npm install
Levantar la aplicación:
Modo producción:
npm run build
npm run preview
Modo desarrollo local:
npm run dev
Verificar en la terminal que la aplicación quede disponible en http://localhost:5173/
Paso 4: Validación final
Abrir http://localhost:5173/ en el navegador.
Iniciar sesión con un usuario registrado.
Confirmar que el Dashboard cargue los datos desde MySQL.
Pruebas

Desde la carpeta backend, con el entorno virtual activado:

python manage.py test
Estructura del proyecto
proyecto-smoke-test/
├── backend/            # API REST con Django
│   ├── config/         # Configuración del proyecto (settings.py, urls.py)
│   ├── tracker/        # App principal: modelos, serializers, vistas y permisos
│   ├── manage.py
│   ├── requirements.txt
│   └── .env.example    # Plantilla de variables de entorno
└── frontend/           # Interfaz en React + Vite
    └── src/
Seguridad
Contraseñas encriptadas con PBKDF2 (Django).
Autenticación con tokens JWT con tiempo de expiración.
Permisos por rol (RBAC) validados en el backend.
CORS restringido a los orígenes autorizados del frontend.
Datos sensibles fuera del código, mediante variables de entorno (.env).