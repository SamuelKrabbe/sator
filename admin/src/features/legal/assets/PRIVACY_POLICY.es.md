# Política de Privacidad

**Última actualización:** 16 de agosto de 2026

## 1. Presentación

Esta Política de Privacidad describe cómo las aplicaciones **Sator** y **Sator Admin** (anteriormente conocidas como **Calculadora SPV** y **Calculadora SPV Admin**) recopilan, utilizan, almacenan y protegen los datos personales de sus usuarios.

Al utilizar cualquiera de las aplicaciones, usted declara ser consciente de esta Política de Privacidad.

---

## 2. Quiénes somos

Las aplicaciones Sator y Sator Admin son sistemas desarrollados para apoyar procesos internos relacionados con la gestión y utilización de información sobre semillas forrajeras, marcas, socios y cultivares.

El tratamiento de los datos es realizado por el **Responsable**, identificado como la empresa responsable de la operación del sistema.

Mientras no se informe el nombre definitivo de la empresa, las referencias al **Responsable** en esta Política deben entenderse como la empresa responsable de la puesta a disposición del sistema.

---

## 3. Datos que recopilamos

### 3.1 Datos proporcionados por el usuario

Según la aplicación utilizada, podrán recopilarse:

#### Sator Admin

* Nombre
* Dirección de correo electrónico
* Contraseña (almacenada de forma protegida)
* Foto de perfil (opcional)
* Función del usuario dentro del sistema (Owner o User)

Además, los usuarios con permisos adecuados podrán registrar:

* Marcas
* Socios
* Cultivares
* Logotipos de marcas y socios
* Otros usuarios autorizados a utilizar el sistema administrativo

#### Sator

La aplicación Sator utiliza un sistema propio de autenticación mediante código de acceso.

Durante su uso podrán utilizarse datos como:

* Nombre de la finca informado por el usuario para la generación de informes;
* Datos relacionados con los cultivares seleccionados;
* Información necesaria para la emisión de informes en PDF.

Estos datos se utilizan exclusivamente en el dispositivo del usuario para el armado del PDF y no se envían ni almacenan en los servidores del Responsable.

### 3.2 Envío de comentarios (feedback)

Los usuarios autenticados pueden enviar mensajes de comentarios, sugerencias o reportes de problemas directamente desde las aplicaciones.

Estos mensajes incluyen la categoría seleccionada, el texto ingresado por el usuario y la identificación del autor (nombre y correo electrónico, en Sator Admin; o marca y código de acceso, en Sator).

Los comentarios se envían por correo electrónico al equipo de soporte y no se almacenan de forma permanente en la base de datos del sistema.

Cuando se envían sin conexión a internet, los comentarios podrán quedar almacenados temporalmente en el dispositivo del usuario hasta que se restablezca la conexión, momento en el que se enviarán automáticamente.

---

## 4. Datos recopilados automáticamente

Para garantizar el correcto funcionamiento del sistema y aumentar su seguridad, podrán recopilarse automáticamente datos como:

* Dirección IP;
* Ubicación aproximada derivada de la dirección IP (como país, estado y, cuando esté disponible, ciudad);
* Idioma del dispositivo;
* Sistema operativo;
* Navegador utilizado;
* Tipo de dispositivo (teléfono, tableta u ordenador);
* Zona horaria informada por el navegador;
* Fecha y hora de acceso;
* Información técnica necesaria para el diagnóstico de errores;
* Registros de autenticación y sesiones;
* Cookies o tecnologías equivalentes, cuando corresponda.

### 4.1 Registros de acceso

Cada inicio de sesión en la aplicación Sator genera un registro con la dirección IP, la ubicación aproximada derivada de ella, el navegador, el sistema operativo, el tipo de dispositivo, la zona horaria informada por el navegador y la fecha y hora del acceso, asociado a la marca cuyo código de acceso se utilizó.

Estos registros se conservan de forma histórica —y no solo durante la sesión— y se utilizan para producir estadísticas agregadas de uso por marca (por ejemplo, la proporción de accesos desde teléfonos o desde una región determinada), conforme a la finalidad de análisis estadístico prevista en la sección 5.

La ubicación aproximada se resuelve en el propio servidor del Responsable a partir de una base de datos MaxMind GeoLite2 descargada previamente. Ningún dato de usuario se envía a MaxMind para esa consulta.

En el futuro podrán recopilarse nuevos datos técnicos para mejorar el rendimiento, la seguridad y la experiencia de uso del sistema.

---

## 5. Finalidad del uso de los datos

Los datos recopilados se utilizan exclusivamente para finalidades legítimas relacionadas con el funcionamiento del sistema, incluyendo:

* autenticación de usuarios;
* control de permisos;
* recuperación de acceso;
* mantenimiento de sesiones;
* prevención de fraudes y accesos indebidos;
* auditoría y seguridad;
* generación de informes;
* mejora continua de las aplicaciones;
* soporte técnico;
* análisis estadístico de uso;
* planificación comercial y estratégica, utilizando preferentemente información agregada.

Los datos no serán utilizados para finalidades incompatibles con las descritas en esta Política.

---

## 6. Compartición de datos

Los datos podrán ser procesados por proveedores de servicios necesarios para el funcionamiento de la plataforma.

Actualmente, el sistema podrá utilizar servicios como:

* Railway (alojamiento y base de datos);
* Vercel (alojamiento de la aplicación y, en la aplicación Sator, métricas de uso agregadas y anónimas, mediante Vercel Analytics);
* Cloudflare R2 (almacenamiento de logotipos e imágenes autorizadas, compatible con el protocolo S3);
* Resend (envío de invitaciones de acceso y de mensajes de feedback/soporte por correo electrónico);
* MaxMind (proveedor de la base de datos GeoLite2 utilizada para la ubicación aproximada; la consulta se realiza localmente y ningún dato de usuario se transmite a MaxMind).

Estos proveedores reciben únicamente la información necesaria para la prestación de sus respectivos servicios.

El Responsable podrá sustituir a estos proveedores por otros equivalentes cuando sea necesario, manteniendo un nivel adecuado de protección de los datos personales.

---

## 7. Almacenamiento

Los datos se almacenan en una base de datos PostgreSQL alojada en infraestructura contratada por el Responsable.

Se adoptan medidas técnicas y administrativas razonables para reducir los riesgos de acceso no autorizado, alteración, divulgación o destrucción de los datos.

Aunque ningún sistema es completamente inmune a incidentes de seguridad, procuramos adoptar buenas prácticas de protección de la información.

La aplicación Sator también mantiene, en el dispositivo del usuario, una copia local de datos operativos (como el catálogo de cultivares y los mensajes de feedback pendientes de envío) para permitir su funcionamiento incluso sin conexión a internet. Esta copia local se sincroniza automáticamente con el servidor cuando se restablece la conexión y no constituye un almacenamiento adicional de datos personales.

---

## 8. Contraseñas

Las contraseñas de los usuarios no se almacenan en texto plano.

Se utilizan mecanismos seguros de protección para impedir su lectura directa, incluso por administradores del sistema.

---

## 9. Eliminación de datos

El usuario podrá solicitar la eliminación definitiva de su cuenta.

Una vez realizada la eliminación, los datos personales asociados a la cuenta serán eliminados del sistema, salvo en los casos legales que exijan su conservación.

---

## 10. Derechos del titular

De conformidad con la Ley General de Protección de Datos de Brasil (Lei Geral de Proteção de Dados, Ley n.º 13.709/2018), el titular podrá solicitar, cuando corresponda:

* confirmación de la existencia de tratamiento;
* acceso a los datos personales;
* corrección de información incorrecta;
* actualización de datos;
* eliminación de la cuenta;
* información sobre el tratamiento realizado.

Las solicitudes podrán enviarse a la dirección de correo electrónico indicada en esta Política.

---

## 11. Niños, niñas y adolescentes

El sistema no cuenta con una restricción específica de edad.

Sin embargo, se trata de una plataforma destinada principalmente al uso por personas autorizadas por las empresas clientes del Responsable.

Cuando la legislación aplicable lo exija, el uso por parte de menores deberá contar con la participación o autorización de sus responsables legales.

---

## 12. Seguridad

Se adoptan medidas destinadas a proteger la información tratada por el sistema, incluyendo controles de autenticación, gestión de permisos y registros de actividades relevantes.

Los usuarios que utilicen el sistema de forma maliciosa podrán tener su acceso suspendido o revocado.

---

## 13. Cookies y sesiones

Las aplicaciones podrán utilizar cookies o tecnologías equivalentes para:

* autenticación;
* mantenimiento de sesiones;
* seguridad;
* prevención de accesos indebidos;
* funcionamiento adecuado del sistema.

Estas tecnologías no se utilizan para publicidad conductual.

---

## 14. Cambios en esta Política

Esta Política podrá actualizarse periódicamente para reflejar mejoras del sistema, cambios legales o cambios operativos.

Cuando existan cambios relevantes, la versión actualizada estará disponible para los usuarios.

La fecha de la última actualización siempre se indicará al inicio de este documento.

---

## 15. Contacto

Si tiene dudas sobre esta Política o sobre el tratamiento de datos personales, comuníquese a través del siguiente correo electrónico:

**Correo electrónico:** [suporte.calculadoraspv@gmail.com](mailto:suporte.calculadoraspv@gmail.com)

---

## 16. Aceptación

Al utilizar las aplicaciones Sator o Sator Admin, el usuario declara haber leído esta Política de Privacidad y estar de acuerdo con el tratamiento de sus datos en la forma aquí descrita.
