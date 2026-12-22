// Multi-language UI engine for Sac-Norad — Local File Studio (10 languages, RTL-ready)
import { applyDeepStudioTranslations } from './i18nDeep.js';

export const LANGUAGES = [
  { code: 'en', short: 'EN', native: 'English', rtl: false },
  { code: 'fi', short: 'FI', native: 'Suomi', rtl: false },
  { code: 'es', short: 'ES', native: 'Español', rtl: false },
  { code: 'de', short: 'DE', native: 'Deutsch', rtl: false },
  { code: 'fr', short: 'FR', native: 'Français', rtl: false },
  { code: 'ar', short: 'AR', native: 'العربية', rtl: true },
  { code: 'ur', short: 'UR', native: 'اردو', rtl: true },
  { code: 'hi', short: 'HI', native: 'हिन्दी', rtl: false },
  { code: 'zh', short: 'ZH', native: '中文', rtl: false },
  { code: 'ja', short: 'JA', native: '日本語', rtl: false },
];

const LANG_MAP = new Map(LANGUAGES.map((l) => [l.code, l]));
const STORAGE_KEY = 'sac-norad-lang';

const UI = {
  en: {
    nav_overview: 'Overview',
    nav_documents: 'Documents',
    nav_privacy: 'Privacy',
    nav_media: 'Media',
    nav_datadev: 'Data & Dev',
    nav_search: 'Search',
    nav_install: 'Install App',
    nav_local: '100% Local',
    nav_offline: 'Offline Ready',
    rail_studios: 'Studios',
    rail_recent: 'Recent',
    hero_eyebrow: 'Private by Design · Zero Uploads',
    hero_title_1: 'Your files.',
    hero_title_2: 'Processed right here.',
    hero_sub: '500+ tools consolidated into 17 browser-native studios — 3D map prints, infinite whiteboard, PDFs, searchable OCR, business docs, screen & webcam, redaction, AES-256 vault, image studio, audio FX & GIF, barcodes, calculators, LaTeX & dev utilities. Fast, offline-ready, free forever — your files never leave your device.',
    hero_cta_primary: 'Start with Images to PDF',
    hero_cta_secondary: 'Explore all 500+ tools',
    drop_title: 'Drop any file here — or paste with {KEY}',
    drop_sub: 'PDF, photos, video, audio, JSON/CSV, ZIP or .sacvault · Auto-opens locally',
    drop_btn: 'Choose File',
    whats_new_pill: 'What’s New',
    whats_new_sub: 'Expanded to 500+ local tools across 17 studios',
    hero_hide: 'Hide intro',
    hero_about: 'About',
    hero_compact_meta: '500+ tools in 17 local studios',
    shelf_recipes: 'Workflow Recipes',
    shelf_recipes_sub: 'Chain studios locally in 1 click',
    bento_title: '500+ tools. Seventeen calm studios.',
    bento_sub: 'Click any studio or press {KEY} to jump anywhere.',
    open_studio: 'Open',
    p1_t: 'Zero server uploads.',
    p1_d: 'Bank statements, IDs, and personal videos stay strictly inside your browser memory. Nothing is sent to the cloud.',
    p2_t: 'Instant local speed.',
    p2_d: 'No upload queues, no waiting for remote servers, and no artificial file count caps or paywalls.',
    p3_t: 'Works completely offline.',
    p3_d: 'Install as a lightweight PWA and keep working on flights or offline networks with zero friction.',
    footer_contact: 'Contact',
    footer_privacy: 'Privacy Proof',
    footer_hire: 'Websites & Hosting',
    spotlight_ph: 'Search tools or tasks (e.g. ocr, 2mb, invoice, redact, jwt, wifi)…',
    privacy_title: '100% Local Privacy Proof',
    privacy_sub: 'Sac-Norad has zero backend servers and zero upload endpoints.',
    privacy_tip: 'Tip: Disconnect Wi-Fi and run any studio to verify yourself.',
    privacy_done: 'Done',
    contact_title: 'Get in touch.',
    contact_sub: 'Sac-Norad is built independently and runs 100% locally in your browser. The fastest way to reach me is on X, by email, or on GitHub.',
    contact_bug_t: 'Report a bug',
    contact_bug_d: 'Tell me which studio, what you did, and what happened. Please don’t attach private files — describe them or send a harmless sample instead.',
    contact_req_t: 'Request a studio',
    contact_req_d: 'Missing something you need? Describe the workflow and I’ll see if it can run cleanly and 100% locally in the browser.',
    contact_hi_t: 'Say hi',
    contact_hi_d: 'Feedback, ideas, or just letting me know Sac-Norad saved you time — always glad to hear from you.',
    contact_hire_badge: 'Open to collaborations',
    contact_hire_kicker: 'Open Source & Projects',
    contact_hire_t: 'Interested in collaborating on a web project?',
    contact_hire_d: 'Sac-Norad is a personal, non-commercial open-source project. Always happy to connect with makers and developers to exchange ideas or collaborate on clean, privacy-first browser tools.',
    contact_hire_p1: 'Open-Source Tools',
    contact_hire_p2: 'Web & UI Craft',
    contact_hire_p3: 'Side Projects & Ideas',
    contact_hire_email: 'Send an email →',
    contact_hire_dm: 'Connect on X',
    studios: {
      'images-to-pdf': ['Images to PDF', 'Photos & scans to A4 / Letter PDF', 'Attach photos or scans, drag to arrange exact page order, rotate, pick A4 or Letter, and export a crisp PDF.'],
      'pdf-studio': ['PDF Studio', 'Merge, split, text & PDF → Images', 'Merge multiple PDFs, reorder or rotate pages, split pages, extract text, or export PDF pages as crisp PNG/JPG images.'],
      'compress-studio': ['Compress Studio', 'Target MB/KB PDF & Level 9 ZIP', 'Fit PDFs under exact MB/KB portal limits, run lossless cleanup, pack Level 9 ZIPs, or inspect & unzip locally.'],
      'redact-studio': ['Redact Studio', 'Permanent PDF & photo blackout', 'Permanently black out or blur SSNs, bank numbers, and addresses on PDFs or photos—flattened so nothing can be uncovered.'],
      'file-vault': ['File Vault (AES-256)', 'Single & batch file encryption', 'Encrypt single files or multi-file bundles with AES-256-GCM password protection before emailing or backing up.'],
      'pdf-sign': ['PDF Sign & Stamp', 'Signatures, watermarks & numbers', 'Draw or type a signature, drag it onto any page, add diagonal watermarks, and stamp clean page numbers.'],
      'pdf-reader': ['PDF Reader', 'High-DPI viewer & Night Mode', 'Distraction-free high-DPI reading with thumbnail navigation, fit-to-width zoom, keyboard shortcuts, and night invert mode.'],
      'invoice-studio': ['Invoice Studio', 'Clean A4 invoices & receipts PDF', 'Build clean freelancer invoices & receipts with logo, tax/discount math, local draft auto-save, and crisp A4 PDF export.'],
      'image-optimizer': ['Image Optimizer', 'Convert, crop, resize & strip EXIF', 'Bulk convert WebP, JPEG, and PNG with social/passport crops, Visually Lossless preset, and automatic EXIF stripping.'],
      'audio-studio': ['Audio Studio', 'Extract video audio, trim & MP3', 'Extract audio tracks from video files or convert audio to MP3 or lossless WAV with an interactive waveform trimmer.'],
      'screen-recorder': ['Screen & Mic Recorder', 'Screen, tab & mic capture locally', 'Record a screen, browser tab, or voice memo locally with zero installs, then save WebM or send straight to Audio Studio.'],
      'ocr-studio': ['OCR Studio', 'Image & scanned PDF to text', 'Extract copyable text from screenshots, receipts, and scanned PDFs 100% locally via WebAssembly OCR.'],
      'data-studio': ['Data Studio', 'JSON, YAML, CSV, Diff & Markdown', 'Format JSON & YAML, convert CSV ↔ JSON ↔ Markdown tables, compare diffs, and write live Markdown → HTML/PDF.'],
      'dev-studio': ['Dev Studio', 'JWT, Regex, Base64, Color & Cron', 'Offline Base64/URL codec, JWT inspector, live Regex tester, SHA-256/512 checksums, WCAG Color Contrast & Cron explainer.'],
      'qr-studio': ['QR & Wi-Fi Cards', 'Vector QR & printable Wi-Fi cards', 'Generate crisp vector SVG or PNG QR codes and design printable minimalist home Wi-Fi cards guests can scan instantly.'],
      'whiteboard': ['Whiteboard & Simulator', 'Infinite canvas, draw.io shapes & live traffic sim', 'Freeform infinite canvas with shapes, bound arrows, sticky notes, draw.io templates, live traffic simulation & 60fps MP4 export.'],
      'map-3d': ['3D Map Print Studio', 'Terrain, 3D buildings, streets & water → watertight .STL', 'Select any city block or mountain on the map to build slicer-ready watertight .STL, .OBJ & multi-color AMS packs locally.'],
    },
  },
  es: {
    nav_overview: 'Inicio',
    nav_documents: 'Documentos',
    nav_privacy: 'Privacidad',
    nav_media: 'Medios',
    nav_datadev: 'Datos y Dev',
    nav_search: 'Buscar',
    nav_install: 'Instalar App',
    nav_local: '100% Local',
    nav_offline: 'Sin conexión',
    rail_studios: 'Estudios',
    rail_recent: 'Recientes',
    hero_eyebrow: 'Privado por diseño · Cero subidas',
    hero_title_1: 'Tus archivos.',
    hero_title_2: 'Procesados aquí mismo.',
    hero_sub: 'Diecisiete estudios en tu navegador para mapas 3D, pizarra infinita, PDF, OCR, facturas, grabación de pantalla, censura, cifrado AES-256, imágenes, audio, datos y código. Rápido, sin conexión y gratis para siempre.',
    hero_cta_primary: 'Empezar con Imágenes a PDF',
    hero_cta_secondary: 'Explorar las 15 herramientas',
    drop_title: 'Suelta cualquier archivo aquí — o pega con {KEY}',
    drop_sub: 'PDF, fotos, vídeo, audio, JSON/CSV, ZIP o .sacvault · Se abre localmente',
    drop_btn: 'Elegir archivo',
    whats_new_pill: 'Novedades',
    whats_new_sub: '3 nuevos estudios locales',
    hero_hide: 'Ocultar intro',
    hero_about: 'Acerca de',
    hero_compact_meta: '500+ herramientas · 17 estudios',
    shelf_recipes: 'Flujos rápidos',
    shelf_recipes_sub: 'Encadena estudios en 1 clic',
    bento_title: 'Diecisiete estudios. Un espacio tranquilo.',
    bento_sub: 'Haz clic en cualquier estudio o pulsa {KEY} para saltar.',
    open_studio: 'Abrir',
    p1_t: 'Cero subidas al servidor.',
    p1_d: 'Extractos bancarios, documentos y vídeos se quedan en la memoria de tu navegador. Nada se envía a la nube.',
    p2_t: 'Velocidad local instantánea.',
    p2_d: 'Sin colas de subida, sin esperar servidores remotos y sin límites artificiales ni suscripciones.',
    p3_t: 'Funciona sin conexión.',
    p3_d: 'Instálalo como PWA ligera y sigue trabajando en vuelos o redes sin internet.',
    footer_contact: 'Contacto',
    footer_privacy: 'Prueba de privacidad',
    footer_hire: 'Webs y Hosting',
    spotlight_ph: 'Buscar herramientas (ej. ocr, 2mb, factura, censurar, jwt, wifi)…',
    privacy_title: 'Prueba de Privacidad 100% Local',
    privacy_sub: 'Sac-Norad no tiene servidores backend ni endpoints de subida.',
    privacy_tip: 'Consejo: Desconecta el Wi-Fi y prueba cualquier estudio tú mismo.',
    privacy_done: 'Listo',
    contact_title: 'Ponte en contacto.',
    contact_sub: 'Sac-Norad se desarrolla de forma independiente y funciona 100% en tu navegador. Puedes escribirme en X, por correo o en GitHub.',
    contact_bug_t: 'Reportar un error',
    contact_bug_d: 'Cuéntame qué estudio usaste y qué ocurrió. No adjuntes archivos privados; envía un ejemplo inofensivo.',
    contact_req_t: 'Solicitar un estudio',
    contact_req_d: '¿Te falta una herramienta? Describe el flujo y veré si puede ejecutarse 100% en el navegador.',
    contact_hi_t: 'Saludar',
    contact_hi_d: 'Comentarios, ideas o simplemente contar que Sac-Norad te ahorró tiempo — siempre bienvenidos.',
    contact_hire_badge: 'Abierto a colaboraciones',
    contact_hire_kicker: 'Código abierto y proyectos',
    contact_hire_t: '¿Te interesa colaborar en un proyecto web?',
    contact_hire_d: 'Sac-Norad es un proyecto personal de código abierto sin fines comerciales. Siempre encantado de conectar con creadores y desarrolladores para intercambiar ideas o colaborar en herramientas locales.',
    contact_hire_p1: 'Herramientas open source',
    contact_hire_p2: 'Diseño web y UI',
    contact_hire_p3: 'Proyectos personales e ideas',
    contact_hire_email: 'Enviar correo →',
    contact_hire_dm: 'Conectar en X',
    studios: {
      'images-to-pdf': ['Imágenes a PDF', 'Fotos y escaneos a PDF A4 / Carta', 'Adjunta fotos, reordena páginas, gira, elige A4 o Carta y exporta un PDF nítido.'],
      'pdf-studio': ['PDF Studio', 'Unir, dividir, texto y PDF a imágenes', 'Une varios PDF, reordena o gira páginas, extrae texto o exporta páginas como PNG/JPG.'],
      'compress-studio': ['Comprimir Studio', 'Ajustar PDF a MB/KB y ZIP Nivel 9', 'Reduce PDF por debajo de límites exactos en MB/KB, crea ZIP sin pérdida o descomprime localmente.'],
      'redact-studio': ['Censurar PDF', 'Tachado permanente en PDF y fotos', 'Oculta o pixela datos sensibles en PDF o fotos — aplanado para que nunca puedan revelarse.'],
      'file-vault': ['Bóveda (AES-256)', 'Cifrado de archivos y lotes', 'Cifra uno o varios archivos con AES-256-GCM antes de enviarlos o hacer copias de seguridad.'],
      'pdf-sign': ['Firmar PDF', 'Firmas, marcas de agua y números', 'Dibuja o escribe tu firma, arrástrala a cualquier página y añade marcas de agua o numeración.'],
      'pdf-reader': ['Lector PDF', 'Visor de alta nitidez y modo noche', 'Lectura sin distracciones con miniaturas, zoom, atajos de teclado y modo nocturno.'],
      'invoice-studio': ['Facturas Studio', 'Facturas y recibos A4 en PDF', 'Crea facturas y recibos limpios con logotipo, impuestos, descuentos y exportación a PDF A4.'],
      'image-optimizer': ['Optimizador Imagen', 'Convertir, recortar y quitar EXIF', 'Convierte WebP, JPEG y PNG en lote, recorta para redes o pasaporte y borra metadatos EXIF.'],
      'audio-studio': ['Audio Studio', 'Extraer audio, recortar y MP3/WAV', 'Extrae audio de vídeos o convierte a MP3 y WAV con recorte interactivo de onda.'],
      'screen-recorder': ['Grabador Pantalla', 'Graba pantalla, pestaña o micro', 'Graba tu pantalla, pestaña o nota de voz sin instalar nada y envíalo a Audio Studio.'],
      'ocr-studio': ['OCR Studio', 'Imagen y PDF escaneado a texto', 'Extrae texto copiable de capturas, recibos y PDF escaneados 100% en local con WebAssembly.'],
      'data-studio': ['Datos Studio', 'JSON, YAML, CSV, Diff y Markdown', 'Formatea JSON/YAML, convierte CSV ↔ JSON ↔ tablas Markdown, compara textos y edita Markdown.'],
      'dev-studio': ['Dev Studio', 'JWT, Regex, Base64, Color y Cron', 'Base64/URL, inspector JWT offline, Regex en vivo, hashes SHA-256/512, contraste WCAG y Cron.'],
      'qr-studio': ['QR y Tarjeta Wi-Fi', 'QR vectorial y tarjetas imprimibles', 'Genera códigos QR SVG/PNG y diseña tarjetas Wi-Fi minimalistas listas para imprimir.'],
      'whiteboard': ['Pizarra y Simulador', 'Lienzo infinito, formas draw.io y tráfico en vivo', 'Lienzo infinito con formas, flechas enlazadas, notas adhesivas, plantillas y exportación MP4 a 60fps.'],
      'map-3d': ['Mapas 3D para Imprimir', 'Terreno, edificios 3D, calles y agua → .STL', 'Selecciona cualquier ciudad o montaña en el mapa y exporta modelos .STL, .OBJ y packs multicolor AMS.'],
    },
  },
  de: {
    nav_overview: 'Übersicht',
    nav_documents: 'Dokumente',
    nav_privacy: 'Datenschutz',
    nav_media: 'Medien',
    nav_datadev: 'Daten & Dev',
    nav_search: 'Suchen',
    nav_install: 'App installieren',
    nav_local: '100% Lokal',
    nav_offline: 'Offline bereit',
    rail_studios: 'Studios',
    rail_recent: 'Zuletzt',
    hero_eyebrow: 'Privat by Design · Keine Uploads',
    hero_title_1: 'Deine Dateien.',
    hero_title_2: 'Direkt hier verarbeitet.',
    hero_sub: 'Siebzehn Browser-Studios für 3D-Karten, Whiteboard, PDF, OCR, Rechnungen, Bildschirmaufnahme, Schwärzung, AES-256-Verschlüsselung, Bilder, Audio, Daten & Dev-Tools. Offline-fähig und dauerhaft kostenlos.',
    hero_cta_primary: 'Mit Bilder zu PDF starten',
    hero_cta_secondary: 'Alle 15 Tools entdecken',
    drop_title: 'Beliebige Datei ablegen — oder mit {KEY} einfügen',
    drop_sub: 'PDF, Fotos, Video, Audio, JSON/CSV, ZIP oder .sacvault · Öffnet lokal',
    drop_btn: 'Datei wählen',
    whats_new_pill: 'Neu',
    whats_new_sub: '3 neue lokale Studios',
    hero_hide: 'Intro ausblenden',
    hero_about: 'Info',
    hero_compact_meta: '500+ Tools · 17 Studios',
    shelf_recipes: 'Workflows',
    shelf_recipes_sub: 'Studios mit 1 Klick verketten',
    bento_title: 'Siebzehn Studios. Ein ruhiger Arbeitsbereich.',
    bento_sub: 'Klicke ein Studio oder drücke {KEY} zum Springen.',
    open_studio: 'Öffnen',
    p1_t: 'Null Server-Uploads.',
    p1_d: 'Kontoauszüge, Ausweise und Videos bleiben strikt im Arbeitsspeicher deines Browsers.',
    p2_t: 'Sofortige lokale Geschwindigkeit.',
    p2_d: 'Keine Warteschlangen, keine Remote-Server, keine künstlichen Limits oder Paywalls.',
    p3_t: 'Vollständig offline nutzbar.',
    p3_d: 'Als schlanke PWA installieren und selbst im Flugmodus weiterarbeiten.',
    footer_contact: 'Kontakt',
    footer_privacy: 'Datenschutz-Nachweis',
    footer_hire: 'Websites & Hosting',
    spotlight_ph: 'Tools suchen (z. B. ocr, 2mb, rechnung, schwärzen, jwt, wifi)…',
    privacy_title: '100% Lokaler Datenschutz-Nachweis',
    privacy_sub: 'Sac-Norad besitzt keine Backend-Server und keine Upload-Endpunkte.',
    privacy_tip: 'Tipp: Trenne dein WLAN und teste jedes Studio selbst offline.',
    privacy_done: 'Fertig',
    contact_title: 'Kontakt aufnehmen.',
    contact_sub: 'Sac-Norad wird unabhängig entwickelt und läuft zu 100% lokal im Browser. Am schnellsten erreichst du mich über X, E-Mail oder GitHub.',
    contact_bug_t: 'Fehler melden',
    contact_bug_d: 'Sag mir, welches Studio und was passiert ist. Bitte keine privaten Dateien anhängen.',
    contact_req_t: 'Studio vorschlagen',
    contact_req_d: 'Fehlt dir eine Funktion? Beschreibe den Ablauf — ich prüfe, ob er 100% lokal im Browser läuft.',
    contact_hi_t: 'Hallo sagen',
    contact_hi_d: 'Feedback, Ideen oder einfach ein kurzes Hallo — jederzeit willkommen.',
    contact_hire_badge: 'Offen für Kooperationen',
    contact_hire_kicker: 'Open Source & Projekte',
    contact_hire_t: 'Lust auf Austausch oder gemeinsame Web-Projekte?',
    contact_hire_d: 'Sac-Norad ist ein privates, nicht-kommerzielles Open-Source-Projekt. Ich freue mich immer über Austausch mit Entwicklern und Kreativen rund um saubere, datenschutzfreundliche Browser-Tools.',
    contact_hire_p1: 'Open-Source-Tools',
    contact_hire_p2: 'Web- & UI-Design',
    contact_hire_p3: 'Nebenprojekte & Ideen',
    contact_hire_email: 'E-Mail senden →',
    contact_hire_dm: 'Auf X vernetzen',
    studios: {
      'images-to-pdf': ['Bilder zu PDF', 'Fotos & Scans als A4-PDF', 'Fotos anhängen, sortieren, drehen, A4 oder Letter wählen und gestochen scharfes PDF exportieren.'],
      'pdf-studio': ['PDF Studio', 'Zusammenfügen, Teilen & Bilder', 'PDFs verbinden, Seiten neu ordnen, teilen, Text extrahieren oder als PNG/JPG exportieren.'],
      'compress-studio': ['Komprimieren', 'PDF unter MB/KB & Level-9 ZIP', 'PDFs exakt unter Portal-Limits verkleinern, verlustfreie ZIPs packen oder lokal entpacken.'],
      'redact-studio': ['Schwärzen', 'Dauerhaftes Schwärzen & Pixeln', 'Sensible Daten in PDFs oder Fotos unwiderruflich schwärzen oder verpixeln.'],
      'file-vault': ['Dateitresor (AES-256)', 'Einzel- & Stapel-Verschlüsselung', 'Dateien oder ganze Pakete mit AES-256-GCM lokal vor dem Versand verschlüsseln.'],
      'pdf-sign': ['PDF Signieren', 'Unterschriften & Wasserzeichen', 'Unterschrift zeichnen oder tippen, platzieren sowie Wasserzeichen und Seitenzahlen einfügen.'],
      'pdf-reader': ['PDF Reader', 'Hi-DPI Ansicht & Nachtmodus', 'Ablenkungsfreies Lesen mit Vorschauleiste, Zoom, Kurzbefehlen und Nachtmodus.'],
      'invoice-studio': ['Rechnungen Studio', 'A4-Rechnungen & Quittungen', 'Minimalistische Rechnungen und Quittungen mit Logo, Steuer, Rabatt und A4-PDF-Export.'],
      'image-optimizer': ['Bild-Optimierer', 'Konvertieren, Zuschneiden, EXIF', 'WebP/JPEG/PNG umwandeln, Social-/Passfoto-Zuschnitt und automatisches EXIF-Entfernen.'],
      'audio-studio': ['Audio Studio', 'Audio extrahieren, schneiden', 'Tonspuren aus Videos extrahieren, per Wellenform schneiden und als MP3 oder WAV speichern.'],
      'screen-recorder': ['Bildschirmrekorder', 'Screen, Tab & Mikro lokal', 'Bildschirm, Tab oder Sprachnotiz ohne Installation aufnehmen und lokal als WebM speichern.'],
      'ocr-studio': ['OCR Studio', 'Bild & Scan-PDF zu Text', 'Kopierbaren Text aus Screenshots, Belegen und gescannten PDFs 100% lokal per WebAssembly erkennen.'],
      'data-studio': ['Daten Studio', 'JSON, YAML, CSV, Diff & MD', 'JSON/YAML formatieren, CSV ↔ JSON ↔ Markdown-Tabellen, Diff-Vergleich und Live-Markdown.'],
      'dev-studio': ['Dev Studio', 'JWT, Regex, Base64, Farbe, Cron', 'Base64/URL, Offline-JWT-Inspektor, Live-Regex, SHA-256/512, WCAG-Kontrast & Cron-Erklärer.'],
      'qr-studio': ['QR & WLAN-Karten', 'Vektor-QR & druckbare Karten', 'Gestochen scharfe SVG/PNG-QR-Codes und minimalistische WLAN-Karten zum Ausdrucken.'],
      'whiteboard': ['Whiteboard & Simulator', 'Unendliche Zeichenfläche, draw.io-Formen & Live-Sim', 'Freihand-Canvas mit Formen, Pfeilen, Haftnotizen, Vorlagen, Live-Traffic-Simulation & 60fps-MP4-Export.'],
      'map-3d': ['3D-Kartendruck-Studio', 'Gelände, 3D-Gebäude, Straßen & Wasser → .STL', 'Wähle einen beliebigen Kartenausschnitt und exportiere wasserdichte .STL-, .OBJ- & Mehrfarb-AMS-Pakete.'],
    },
  },
  fr: {
    nav_overview: 'Accueil',
    nav_documents: 'Documents',
    nav_privacy: 'Confidentialité',
    nav_media: 'Médias',
    nav_datadev: 'Données & Dev',
    nav_search: 'Rechercher',
    nav_install: 'Installer l’app',
    nav_local: '100% Local',
    nav_offline: 'Hors ligne',
    rail_studios: 'Studios',
    rail_recent: 'Récents',
    hero_eyebrow: 'Privé par conception · Zéro envoi',
    hero_title_1: 'Vos fichiers.',
    hero_title_2: 'Traités ici même.',
    hero_sub: 'Dix-sept studios natifs dans votre navigateur pour cartes 3D, tableau blanc, PDF, OCR, factures, capture d’écran, masquage, chiffrement AES-256, images, audio, données et outils dev. Rapide, hors ligne et gratuit.',
    hero_cta_primary: 'Commencer avec Images en PDF',
    hero_cta_secondary: 'Explorer les 15 outils',
    drop_title: 'Déposez n’importe quel fichier — ou collez avec {KEY}',
    drop_sub: 'PDF, photos, vidéo, audio, JSON/CSV, ZIP ou .sacvault · Ouverture locale',
    drop_btn: 'Choisir un fichier',
    whats_new_pill: 'Nouveau',
    whats_new_sub: '3 nouveaux studios locaux',
    hero_hide: 'Masquer',
    hero_about: 'À propos',
    hero_compact_meta: '500+ outils · 17 studios',
    shelf_recipes: 'Recettes',
    shelf_recipes_sub: 'Enchaînez les studios en 1 clic',
    bento_title: 'Dix-sept studios. Un espace serein.',
    bento_sub: 'Cliquez sur un studio ou appuyez sur {KEY} pour naviguer.',
    open_studio: 'Ouvrir',
    p1_t: 'Zéro envoi vers un serveur.',
    p1_d: 'Relevés bancaires, pièces d’identité et vidéos restent strictement dans la mémoire de votre navigateur.',
    p2_t: 'Vitesse locale instantanée.',
    p2_d: 'Aucune file d’attente, aucun serveur distant et aucune limite artificielle.',
    p3_t: 'Fonctionne hors ligne.',
    p3_d: 'Installez la PWA légère et continuez à travailler en avion ou sans réseau.',
    footer_contact: 'Contact',
    footer_privacy: 'Preuve de confidentialité',
    footer_hire: 'Sites web & Hébergement',
    spotlight_ph: 'Rechercher un outil (ex. ocr, 2mo, facture, masquer, jwt, wifi)…',
    privacy_title: 'Preuve de Confidentialité 100% Locale',
    privacy_sub: 'Sac-Norad n’a aucun serveur backend ni aucun point d’envoi.',
    privacy_tip: 'Astuce : Coupez le Wi-Fi et testez n’importe quel studio vous-même.',
    privacy_done: 'Fermer',
    contact_title: 'Prendre contact.',
    contact_sub: 'Sac-Norad est développé de manière indépendante et s’exécute à 100% dans votre navigateur. Contactez-moi sur X, par e-mail ou sur GitHub.',
    contact_bug_t: 'Signaler un bug',
    contact_bug_d: 'Indiquez le studio et ce qui s’est passé. N’envoyez pas de fichiers privés — utilisez un exemple neutre.',
    contact_req_t: 'Demander un studio',
    contact_req_d: 'Un outil vous manque ? Décrivez le besoin pour voir s’il peut tourner 100% dans le navigateur.',
    contact_hi_t: 'Dire bonjour',
    contact_hi_d: 'Retours, idées ou simple merci — toujours ravi de vous lire.',
    contact_hire_badge: 'Ouvert aux collaborations',
    contact_hire_kicker: 'Open Source & Projets',
    contact_hire_t: 'Envie de collaborer sur un projet web ?',
    contact_hire_d: 'Sac-Norad est un projet personnel open source et non commercial. Toujours ravi d’échanger avec des créateurs et développeurs autour d’outils web sobres et respectueux de la vie privée.',
    contact_hire_p1: 'Outils open source',
    contact_hire_p2: 'Design web & UI',
    contact_hire_p3: 'Projets perso & idées',
    contact_hire_email: 'Envoyer un e-mail →',
    contact_hire_dm: 'Échanger sur X',
    studios: {
      'images-to-pdf': ['Images en PDF', 'Photos & scans en PDF A4', 'Ajoutez vos images, réorganisez les pages, pivotez et exportez un PDF net.'],
      'pdf-studio': ['PDF Studio', 'Fusionner, diviser, texte & images', 'Fusionnez des PDF, réorganisez les pages, extrayez le texte ou exportez en PNG/JPG.'],
      'compress-studio': ['Compression Studio', 'PDF sous MB/KB & ZIP Niveau 9', 'Réduisez vos PDF sous une taille exacte, créez des ZIP sans perte ou décompressez localement.'],
      'redact-studio': ['Masquer PDF', 'Noircissement permanent PDF & photo', 'Masquez ou floutez définitivement des infos sensibles — aplaties en pixels irréversibles.'],
      'file-vault': ['Coffre (AES-256)', 'Chiffrement fichier & lot', 'Chiffrez un ou plusieurs fichiers en AES-256-GCM avant partage ou sauvegarde.'],
      'pdf-sign': ['Signer PDF', 'Signatures, filigranes & numéros', 'Dessinez ou tapez une signature, placez-la sur vos pages avec filigrane et numérotation.'],
      'pdf-reader': ['Lecteur PDF', 'Lecture HD & Mode Nuit', 'Lecteur épuré avec miniatures, zoom, raccourcis clavier et mode nuit.'],
      'invoice-studio': ['Factures Studio', 'Factures et reçus A4 PDF', 'Créez des factures propres avec logo, TVA, remises et export PDF A4 sans filigrane.'],
      'image-optimizer': ['Optimiseur Image', 'Convertir, recadrer & sans EXIF', 'Convertissez WebP/JPEG/PNG, recadrez pour réseaux ou passeport et supprimez les données EXIF.'],
      'audio-studio': ['Audio Studio', 'Extraire audio, couper & MP3/WAV', 'Extrayez l’audio d’une vidéo ou convertissez en MP3/WAV avec découpe visuelle.'],
      'screen-recorder': ['Capture Écran', 'Écran, onglet & micro local', 'Enregistrez écran, onglet ou mémo vocal sans installation et exportez en WebM ou MP3.'],
      'ocr-studio': ['OCR Studio', 'Image & PDF scanné en texte', 'Extrayez le texte de captures, reçus et PDF scannés 100% localement via WebAssembly.'],
      'data-studio': ['Données Studio', 'JSON, YAML, CSV, Diff & Markdown', 'Formatez JSON/YAML, convertissez CSV ↔ JSON ↔ Markdown, comparez des textes et exportez en HTML/PDF.'],
      'dev-studio': ['Dev Studio', 'JWT, Regex, Base64, Couleur & Cron', 'Base64/URL, inspecteur JWT hors ligne, Regex en direct, SHA-256/512, contraste WCAG et Cron.'],
      'qr-studio': ['QR & Cartes Wi-Fi', 'QR vectoriel & cartes imprimables', 'Générez des QR codes SVG/PNG et des cartes Wi-Fi minimalistes prêtes à imprimer.'],
      'whiteboard': ['Tableau blanc & Simulateur', 'Canevas infini, formes draw.io & simulation', 'Canevas libre avec formes, flèches liées, post-it, modèles, simulation de trafic en direct & export MP4 60fps.'],
      'map-3d': ['Cartes 3D à Imprimer', 'Relief, bâtiments 3D, rues & eau → .STL', 'Sélectionnez une zone sur la carte pour générer des fichiers .STL étanches, .OBJ et packs AMS multicolores.'],
    },
  },
  ar: {
    nav_overview: 'الرئيسية',
    nav_documents: 'المستندات',
    nav_privacy: 'الخصوصية',
    nav_media: 'الوسائط',
    nav_datadev: 'البيانات والبرمجة',
    nav_search: 'بحث',
    nav_install: 'تثبيت التطبيق',
    nav_local: '100% محلي',
    nav_offline: 'جاهز دون إنترنت',
    rail_studios: 'الاستوديوهات',
    rail_recent: 'الأخيرة',
    hero_eyebrow: 'خصوصية كاملة · بدون رفع ملفات',
    hero_title_1: 'ملفاتك.',
    hero_title_2: 'تُعالج هنا مباشرة.',
    hero_sub: 'سبعة عشر استوديو داخل متصفحك لخرائط 3D والسبورة اللانهائية وملفات PDF و OCR والفواتير وتسجيل الشاشة والتعتيم وتشفير AES-256 والصور والصوت والبيانات وأدوات المطورين. سريع، يعمل دون إنترنت، ومجاني للأبد.',
    hero_cta_primary: 'ابدأ بتحويل الصور إلى PDF',
    hero_cta_secondary: 'استكشف جميع الـ 15 أداة',
    drop_title: 'أسقط أي ملف هنا — أو الصق عبر {KEY}',
    drop_sub: 'PDF، صور، فيديو، صوت، JSON/CSV، ZIP أو .sacvault · يفتح محلياً',
    drop_btn: 'اختر ملفاً',
    whats_new_pill: 'جديد',
    whats_new_sub: '3 استوديوهات محلية جديدة',
    hero_hide: 'إخفاء المقدمة',
    hero_about: 'حول',
    hero_compact_meta: '500+ أداة · 17 استوديو',
    shelf_recipes: 'مسارات عمل',
    shelf_recipes_sub: 'اربط الاستوديوهات بنقرة واحدة',
    bento_title: 'سبعة عشر استوديو. مساحة عمل هادئة.',
    bento_sub: 'اختر أي استوديو أو اضغط {KEY} للانتقال السريع.',
    open_studio: 'فتح',
    p1_t: 'صفر رفع إلى الخوادم.',
    p1_d: 'كشوفات البنك والهويات والملفات الخاصة تبقى داخل ذاكرة متصفحك فقط ولا تُرسل أبداً للسحابة.',
    p2_t: 'سرعة محلية فورية.',
    p2_d: 'بدون قوائم انتظار أو خوادم بعيدة وبدون حدود مصطنعة أو اشتراكات.',
    p3_t: 'يعمل بالكامل دون إنترنت.',
    p3_d: 'ثبّته كتطبيق ويب خفيف وواصل العمل حتى في وضع الطيران.',
    footer_contact: 'تواصل معنا',
    footer_privacy: 'إثبات الخصوصية',
    footer_hire: 'مواقع واستضافة',
    spotlight_ph: 'ابحث عن أداة (مثل ocr، 2mb، فاتورة، تشفير، jwt، wifi)…',
    privacy_title: 'إثبات الخصوصية المحلية 100%',
    privacy_sub: 'لا يملك Sac-Norad أي خوادم خلفية أو نقاط لرفع الملفات.',
    privacy_tip: 'نصيحة: افصل الواي فاي وجرّب أي استوديو بنفسك.',
    privacy_done: 'تم',
    contact_title: 'تواصل معي.',
    contact_sub: 'تم بناء Sac-Norad بشكل مستقل ويعمل محلياً 100% داخل متصفحك. أسرع طريقة للتواصل هي عبر X أو البريد أو GitHub.',
    contact_bug_t: 'الإبلاغ عن خطأ',
    contact_bug_d: 'أخبرني باسم الاستوديو وما حدث. يُرجى عدم إرفاق ملفات خاصة — أرسل مثالاً آمناً بدلاً من ذلك.',
    contact_req_t: 'طلب استوديو جديد',
    contact_req_d: 'هل تحتاج أداة إضافية؟ صف المهمة وسأرى إن كانت تعمل محلياً داخل المتصفح.',
    contact_hi_t: 'إرسال تحية',
    contact_hi_d: 'الاقتراحات أو الملاحظات أو مجرد إخباري بأن Sac-Norad وفّر وقتك — مرحباً بها دائماً.',
    contact_hire_badge: 'منفتح على التعاون',
    contact_hire_kicker: 'المصدر المفتوح والمشاريع',
    contact_hire_t: 'هل ترغب في التعاون على مشروع ويب؟',
    contact_hire_d: 'Sac-Norad مشروع شخصي مفتوح المصدر وغير تجاري. يسعدني دائماً التواصل مع المطورين والمبدعين لتبادل الأفكار أو التعاون على أدوات متصفح نظيفة تحترم الخصوصية.',
    contact_hire_p1: 'أدوات مفتوحة المصدر',
    contact_hire_p2: 'تصميم الويب والواجهات',
    contact_hire_p3: 'مشاريع جانبية وأفكار',
    contact_hire_email: 'أرسل بريداً ←',
    contact_hire_dm: 'تواصل على X',
    studios: {
      'images-to-pdf': ['الصور إلى PDF', 'تحويل الصور إلى PDF A4', 'رتّب الصور ودوّرها واختر A4 أو Letter ثم صدّر ملف PDF واضحاً.'],
      'pdf-studio': ['استوديو PDF', 'دمج وتقسيم ونص وصور', 'ادمج ملفات PDF، رتّب الصفحات، استخرج النص أو صدّرها كصور PNG/JPG.'],
      'compress-studio': ['استوديو الضغط', 'ضغط PDF لحجم محدد و ZIP', 'قلّص حجم PDF تحت الحد المطلوب بالميجابايت، أو اضغط وفك ملفات ZIP محلياً.'],
      'redact-studio': ['تعتيم PDF والصور', 'إخفاء دائم للبيانات الحساسة', 'اطمس البيانات السرية نهائياً في PDF والصور بحيث يستحيل كشفها.'],
      'file-vault': ['خزنة الملفات (AES-256)', 'تشفير ملف أو مجموعة ملفات', 'شفّر ملفاتك بكلمة مرور قوية AES-256-GCM قبل مشاركتها أو نسخها احتياطياً.'],
      'pdf-sign': ['توقيع PDF', 'توقيع وعلامات مائية وترقيم', 'ارسم أو اكتب توقيعك وضعه على أي صفحة مع علامة مائية وأرقام صفحات.'],
      'pdf-reader': ['قارئ PDF', 'عرض عالي الدقة ووضع ليلي', 'قراءة هادئة مع مصغّرات الصفحات والتكبير والوضع الليلي.'],
      'invoice-studio': ['استوديو الفواتير', 'فواتير وإيصالات PDF A4', 'أنشئ فواتير وإيصالات أنيقة مع شعار وحساب الضريبة وتصدير PDF فوري.'],
      'image-optimizer': ['محسّن الصور', 'تحويل وقص وحذف EXIF', 'حوّل WebP/JPEG/PNG مع قص جاهز للشبكات وجواز السفر وحذف بيانات الموقع تلقائياً.'],
      'audio-studio': ['استوديو الصوت', 'استخراج الصوت وقصه MP3/WAV', 'استخرج الصوت من الفيديو وقصّ المقطع وصدّره بصيغة MP3 أو WAV.'],
      'screen-recorder': ['مسجّل الشاشة والميكروفون', 'تسجيل محلي بدون تثبيت', 'سجّل شاشتك أو تبويب المتصفح أو مذكرة صوتية محلياً دون أي برامج إضافية.'],
      'ocr-studio': ['استوديو OCR', 'استخراج النص من الصور و PDF', 'استخرج النص القابل للنسخ من الصور والإيصالات وملفات PDF الممسوحة محلياً.'],
      'data-studio': ['استوديو البيانات', 'JSON و YAML و CSV و Markdown', 'نسّق JSON/YAML، حوّل CSV و Markdown، قارن النصوص واكتب Markdown حيّاً.'],
      'dev-studio': ['استوديو المطورين', 'JWT و Regex و Base64 و Cron', 'ترميز Base64، فاحص JWT محلي، Regex، بصمات SHA-256، تباين الألوان و Cron.'],
      'qr-studio': ['رموز QR وبطاقة Wi-Fi', 'QR متجهي وبطاقات للطباعة', 'أنشئ رموز QR عالية الدقة وبطاقات واي فاي أنيقة جاهزة للطباعة.'],
      'whiteboard': ['السبورة اللانهائية والمحاكي', 'لوحة لانهائية وأشكال ومحاكاة مباشرة', 'لوحة رسم حرة بالأشكال والأسهم والملاحظات اللاصقة والقوالب ومحاكاة حركة المرور وتصدير MP4.'],
      'map-3d': ['طباعة الخرائط ثلاثية الأبعاد', 'التضاريس والمباني والطرق والمياه ← .STL', 'اختر أي منطقة على الخريطة لتوليد ملفات .STL و .OBJ وحزم AMS متعددة الألوان للطباعة ثلاثية الأبعاد.'],
    },
  },
  ur: {
    nav_overview: 'جائزہ',
    nav_documents: 'دستاویزات',
    nav_privacy: 'رازداری',
    nav_media: 'میڈیا',
    nav_datadev: 'ڈیٹا اور ڈیو',
    nav_search: 'تلاش',
    nav_install: 'ایپ انسٹال کریں',
    nav_local: '100% لوکل',
    nav_offline: 'آف لائن تیار',
    rail_studios: 'اسٹوڈیوز',
    rail_recent: 'حالیہ',
    hero_eyebrow: 'مکمل رازداری · کوئی اپ لوڈ نہیں',
    hero_title_1: 'آپ کی فائلیں۔',
    hero_title_2: 'یہیں پراسیس ہوں۔',
    hero_sub: 'آپ کے براؤزر میں سترہ پرائیویٹ اسٹوڈیوز: 3D میپ پرنٹ، وائٹ بورڈ، PDF، OCR، انوائس، اسکرین ریکارڈر، ریڈیکٹ، AES-256 انکرپشن، تصاویر، آڈیو، ڈیٹا اور ڈیولپر ٹولز۔ تیز، آف لائن اور ہمیشہ مفت۔',
    hero_cta_primary: 'تصاویر سے PDF شروع کریں',
    hero_cta_secondary: 'تمام 15 ٹولز دیکھیں',
    drop_title: 'کوئی بھی فائل یہاں چھوڑیں — یا {KEY} سے پیسٹ کریں',
    drop_sub: 'PDF، تصاویر، ویڈیو، آڈیو، JSON/CSV، ZIP یا .sacvault · لوکل کھلتا ہے',
    drop_btn: 'فائل منتخب کریں',
    whats_new_pill: 'نیا',
    whats_new_sub: '3 نئے لوکل اسٹوڈیوز',
    hero_hide: 'تعارف چھپائیں',
    hero_about: 'تعارف',
    hero_compact_meta: '500+ ٹولز · 17 اسٹوڈیوز',
    shelf_recipes: 'ورک فلو ترکیبیں',
    shelf_recipes_sub: '1 کلک میں اسٹوڈیوز جوڑیں',
    bento_title: 'سترہ اسٹوڈیوز۔ ایک پُرسکون ورک اسپیس۔',
    bento_sub: 'کسی بھی اسٹوڈیو پر کلک کریں یا فوری تلاش کے لیے {KEY} دبائیں۔',
    open_studio: 'کھولیں',
    p1_t: 'سرور پر صفر اپ لوڈ۔',
    p1_d: 'بینک اسٹیٹمنٹس، شناختی کارڈ اور ذاتی ویڈیوز صرف آپ کے براؤزر میں رہتی ہیں۔ کچھ بھی کلاؤڈ پر نہیں جاتا۔',
    p2_t: 'فوری لوکل رفتار۔',
    p2_d: 'نہ اپ لوڈ کا انتظار، نہ ریموٹ سرورز، اور نہ کوئی پابندی یا فیس۔',
    p3_t: 'مکمل آف لائن چلتا ہے۔',
    p3_d: 'بطور PWA انسٹال کریں اور بغیر انٹرنیٹ یا ایئرپلین موڈ میں بھی استعمال کریں۔',
    footer_contact: 'رابطہ',
    footer_privacy: 'رازداری کا ثبوت',
    footer_hire: 'ویب سائٹس اور ہوسٹنگ',
    spotlight_ph: 'ٹول تلاش کریں (مثلاً ocr, 2mb, invoice, redact, jwt, wifi)…',
    privacy_title: '100% لوکل رازداری کا ثبوت',
    privacy_sub: 'Sac-Norad کا کوئی بیک اینڈ سرور یا فائل اپ لوڈ اینڈ پوائنٹ نہیں ہے۔',
    privacy_tip: 'ٹپ: وائی فائی بند کریں اور کسی بھی اسٹوڈیو کو خود ٹیسٹ کریں۔',
    privacy_done: 'بند کریں',
    contact_title: 'رابطہ کریں۔',
    contact_sub: 'Sac-Norad آزادانہ طور پر بنایا گیا ہے اور 100% آپ کے براؤزر میں چلتا ہے۔ مجھ تک پہنچنے کا تیز ترین طریقہ X، ای میل یا GitHub ہے۔',
    contact_bug_t: 'بگ رپورٹ کریں',
    contact_bug_d: 'بتائیں کون سا اسٹوڈیو تھا اور کیا مسئلہ آیا۔ براہِ کرم ذاتی فائلیں نہ بھیجیں۔',
    contact_req_t: 'نیا اسٹوڈیو تجویز کریں',
    contact_req_d: 'کوئی ٹول چاہیے؟ تفصیل لکھیں تاکہ اسے 100% لوکل براؤزر میں شامل کیا جا سکے۔',
    contact_hi_t: 'سلام کہیں',
    contact_hi_d: 'تجاویز، فیڈ بیک یا صرف یہ بتانا کہ Sac-Norad نے وقت بچایا — ہمیشہ خوش آمدید۔',
    contact_hire_badge: 'تعاون کے لیے کھلا',
    contact_hire_kicker: 'اوپن سورس اور پروجیکٹس',
    contact_hire_t: 'کسی ویب پروجیکٹ پر مل کر کام کرنے میں دلچسپی ہے؟',
    contact_hire_d: 'Sac-Norad ایک ذاتی، غیر تجارتی اوپن سورس پروجیکٹ ہے۔ صاف اور پرائیویسی دوست براؤزر ٹولز پر خیالات کے تبادلے اور تعاون کے لیے ہمیشہ خوش آمدید۔',
    contact_hire_p1: 'اوپن سورس ٹولز',
    contact_hire_p2: 'ویب اور UI ڈیزائن',
    contact_hire_p3: 'سائیڈ پروجیکٹس اور آئیڈیاز',
    contact_hire_email: 'ای میل بھیجیں ←',
    contact_hire_dm: 'X پر رابطہ کریں',
    studios: {
      'images-to-pdf': ['تصاویر سے PDF', 'فوٹوز اور اسکینز سے A4 PDF', 'تصاویر ترتیب دیں، گھمائیں، A4 یا Letter چنیں اور صاف PDF بنائیں۔'],
      'pdf-studio': ['PDF اسٹوڈیو', 'مرج، اسپلٹ، ٹیکسٹ اور تصاویر', 'PDFs جوڑیں، صفحات ترتیب دیں، ٹیکسٹ نکالیں یا PNG/JPG میں محفوظ کریں۔'],
      'compress-studio': ['کمپریس اسٹوڈیو', 'مطلوبہ MB/KB اور لیول 9 ZIP', 'PDF کو مقررہ سائز کے اندر لائیں یا بغیر کوالٹی کھوئے ZIP بنائیں اور کھولیں۔'],
      'redact-studio': ['ریڈیکٹ اسٹوڈیو', 'PDF اور فوٹو میں مستقل چھپائی', 'حساس تفصیلات کو ہمیشہ کے لیے کالا یا دھندلا کریں تاکہ دوبارہ نہ دیکھی جا سکیں۔'],
      'file-vault': ['فائل والٹ (AES-256)', 'سنگل اور بیچ انکرپشن', 'ای میل یا بیک اپ سے پہلے ایک یا متعدد فائلوں کو AES-256-GCM سے لاک کریں۔'],
      'pdf-sign': ['PDF دستخط', 'دستخط، واٹر مارک اور نمبر', 'دستخط بنائیں یا ٹائپ کریں، صفحے پر رکھیں اور واٹر مارک یا پیج نمبر لگائیں۔'],
      'pdf-reader': ['PDF ریڈر', 'ہائی ریزولوشن اور نائٹ موڈ', 'تھمب نیل، زوم، کی بورڈ شارٹ کٹس اور نائٹ موڈ کے ساتھ پرسکون مطالعہ۔'],
      'invoice-studio': ['انوائس اسٹوڈیو', 'صاف A4 انوائس اور رسید PDF', 'لوگو، ٹیکس اور ڈسکاؤنٹ کے ساتھ فوری A4 انوائس اور رسید PDF بنائیں۔'],
      'image-optimizer': ['امیج آپٹیمائزر', 'کنورٹ، کراپ اور EXIF ہٹائیں', 'WebP/JPEG/PNG کنورژن، سوشل/پاسپورٹ کراپ اور لوکیشن ڈیٹا کا خودکار خاتمہ۔'],
      'audio-studio': ['آڈیو اسٹوڈیو', 'ویڈیو سے آڈیو، ٹرم اور MP3', 'ویڈیو سے آڈیو نکالیں، ویو فارم پر کاٹیں اور MP3 یا WAV میں محفوظ کریں۔'],
      'screen-recorder': ['اسکرین اور مائیک ریکارڈر', 'بغیر انسٹالیشن لوکل ریکارڈنگ', 'اسکرین، ٹیب یا وائس میمو ریکارڈ کریں اور WebM یا MP3 میں محفوظ کریں۔'],
      'ocr-studio': ['OCR اسٹوڈیو', 'تصویر اور PDF سے ٹیکسٹ نکالیں', 'اسکرین شاٹس، رسیدوں اور اسکین شدہ PDFs سے 100% لوکل ٹیکسٹ نکالیں۔'],
      'data-studio': ['ڈیٹا اسٹوڈیو', 'JSON، YAML، CSV، Diff اور MD', 'JSON/YAML فارمیٹ کریں، CSV اور Markdown ٹیبل بنائیں اور لائیو Markdown لکھیں۔'],
      'dev-studio': ['ڈیو اسٹوڈیو', 'JWT، Regex، Base64، کلر، Cron', 'Base64/URL، آف لائن JWT، Regex، SHA-256، WCAG کلر کنٹراسٹ اور Cron۔'],
      'qr-studio': ['QR اور وائی فائی کارڈ', 'ویکٹر QR اور پرنٹ ایبل کارڈ', 'صاف SVG/PNG QR کوڈز اور پرنٹ کے لیے وائی فائی کارڈ بنائیں۔'],
      'whiteboard': ['وائٹ بورڈ اور سمیلیٹر', 'لامحدود کینوس، اشکال اور لائیو سمیولیشن', 'اشکال، تیروں، اسٹکی نوٹس، ٹیمپلیٹس، لائیو ٹریفک سمیولیشن اور 60fps MP4 ایکسپورٹ کے ساتھ وائٹ بورڈ۔'],
      'map-3d': ['3D میپ پرنٹ اسٹوڈیو', 'زمین، 3D عمارتیں، سڑکیں اور پانی → .STL', 'نقشے کا کوئی بھی حصہ منتخب کریں اور 3D پرنٹنگ کے لیے .STL، .OBJ اور ملٹی کلر AMS پیک بنائیں۔'],
    },
  },
  hi: {
    nav_overview: 'होम',
    nav_documents: 'दस्तावेज़',
    nav_privacy: 'प्राइवेसी',
    nav_media: 'मीडिया',
    nav_datadev: 'डेटा व डेव',
    nav_search: 'खोजें',
    nav_install: 'ऐप इंस्टॉल करें',
    nav_local: '100% लोकल',
    nav_offline: 'ऑफ़लाइन तैयार',
    rail_studios: 'स्टूडियो',
    rail_recent: 'हालिया',
    hero_eyebrow: 'डिज़ाइन से निजी · ज़ीरो अपलोड',
    hero_title_1: 'आपकी फ़ाइलें।',
    hero_title_2: 'यहीं प्रोसेस होती हैं।',
    hero_sub: '3D मैप प्रिंट, व्हाइटबोर्ड, PDF, OCR, इनवॉइस, स्क्रीन रिकॉर्डर, रिडैक्ट, AES-256 एन्क्रिप्शन, इमेज, ऑडियो, डेटा और डेव टूल्स के 17 ब्राउज़र स्टूडियो। तेज़, ऑफ़लाइन और हमेशा मुफ़्त।',
    hero_cta_primary: 'इमेज से PDF शुरू करें',
    hero_cta_secondary: 'सभी 15 टूल देखें',
    drop_title: 'कोई भी फ़ाइल यहाँ छोड़ें — या {KEY} से पेस्ट करें',
    drop_sub: 'PDF, फ़ोटो, वीडियो, ऑडियो, JSON/CSV, ZIP या .sacvault · लोकल खुलता है',
    drop_btn: 'फ़ाइल चुनें',
    whats_new_pill: 'नया',
    whats_new_sub: '3 नए लोकल स्टूडियो',
    hero_hide: 'परिचय छिपाएँ',
    hero_about: 'परिचय',
    hero_compact_meta: '500+ टूल · 17 स्टूडियो',
    shelf_recipes: 'वर्कफ़्लो रेसिपी',
    shelf_recipes_sub: '1 क्लिक में स्टूडियो जोड़ें',
    bento_title: 'सत्रह स्टूडियो। एक शांत वर्कस्पेस।',
    bento_sub: 'किसी भी स्टूडियो पर क्लिक करें या तुरंत जाने के लिए {KEY} दबाएँ।',
    open_studio: 'खोलें',
    p1_t: 'शून्य सर्वर अपलोड।',
    p1_d: 'बैंक स्टेटमेंट, आईडी और निजी वीडियो केवल आपके ब्राउज़र की मेमोरी में रहते हैं।',
    p2_t: 'तुरंत लोकल गति।',
    p2_d: 'कोई अपलोड कतार नहीं, कोई दूरस्थ सर्वर नहीं और कोई पेवॉल नहीं।',
    p3_t: 'पूरी तरह ऑफ़लाइन।',
    p3_d: 'हल्के PWA के रूप में इंस्टॉल करें और बिना वाई-फ़ाई के भी काम करें।',
    footer_contact: 'संपर्क',
    footer_privacy: 'प्राइवेसी प्रूफ़',
    footer_hire: 'वेबसाइट और होस्टिंग',
    spotlight_ph: 'टूल खोजें (जैसे ocr, 2mb, invoice, redact, jwt, wifi)…',
    privacy_title: '100% लोकल प्राइवेसी प्रूफ़',
    privacy_sub: 'Sac-Norad में कोई बैकएंड सर्वर या अपलोड एंडपॉइंट नहीं है।',
    privacy_tip: 'टिप: वाई-फ़ाई बंद करें और किसी भी स्टूडियो को स्वयं जाँचें।',
    privacy_done: 'बंद करें',
    contact_title: 'संपर्क करें।',
    contact_sub: 'Sac-Norad स्वतंत्र रूप से बनाया गया है और 100% आपके ब्राउज़र में चलता है। X, ईमेल या GitHub पर संपर्क करें।',
    contact_bug_t: 'बग रिपोर्ट करें',
    contact_bug_d: 'बताएँ कौन सा स्टूडियो था और क्या हुआ। कृपया निजी फ़ाइलें न भेजें।',
    contact_req_t: 'नया स्टूडियो सुझाएँ',
    contact_req_d: 'कोई टूल चाहिए? काम बताएँ — हम देखेंगे कि वह 100% ब्राउज़र में चल सकता है या नहीं।',
    contact_hi_t: 'नमस्ते कहें',
    contact_hi_d: 'फ़ीडबैक, सुझाव या अनुभव साझा करना — हमेशा स्वागत है।',
    contact_hire_badge: 'सहयोग के लिए खुला',
    contact_hire_kicker: 'ओपन सोर्स और प्रोजेक्ट्स',
    contact_hire_t: 'किसी वेब प्रोजेक्ट पर साथ काम करना चाहते हैं?',
    contact_hire_d: 'Sac-Norad एक व्यक्तिगत, गैर-व्यावसायिक ओपन-सोर्स प्रोजेक्ट है। प्राइवेसी-केंद्रित ब्राउज़र टूल्स पर विचार साझा करने या सहयोग के लिए हमेशा स्वागत है।',
    contact_hire_p1: 'ओपन-सोर्स टूल्स',
    contact_hire_p2: 'वेब और UI डिज़ाइन',
    contact_hire_p3: 'साइड प्रोजेक्ट्स व आइडिया',
    contact_hire_email: 'ईमेल भेजें →',
    contact_hire_dm: 'X पर जुड़ें',
    studios: {
      'images-to-pdf': ['इमेज से PDF', 'फ़ोटो और स्कैन से A4 PDF', 'फ़ोटो जोड़ें, क्रम बदलें, घुमाएँ और साफ़ PDF डाउनलोड करें।'],
      'pdf-studio': ['PDF स्टूडियो', 'मर्ज, स्प्लिट, टेक्स्ट और इमेज', 'PDF जोड़ें, पेज बदलें, टेक्स्ट निकालें या PNG/JPG के रूप में सेव करें।'],
      'compress-studio': ['कंप्रेस स्टूडियो', 'लक्ष्य MB/KB और लेवल 9 ZIP', 'PDF का आकार MB/KB सीमा के अंदर लाएँ और लोकल ZIP बनाएँ या खोलें।'],
      'redact-studio': ['रिडैक्ट स्टूडियो', 'PDF व फ़ोटो पर स्थायी छुपाव', 'संवेदनशील जानकारी को हमेशा के लिए ब्लैकआउट या ब्लर करें।'],
      'file-vault': ['फ़ाइल वॉल्ट (AES-256)', 'सिंगल और बैच एन्क्रिप्शन', 'फ़ाइलों को साझा करने से पहले AES-256-GCM पासवर्ड से लॉक करें।'],
      'pdf-sign': ['PDF साइन', 'हस्ताक्षर, वॉटरमार्क व नंबर', 'हस्ताक्षर बनाएँ या टाइप करें, वॉटरमार्क और पेज नंबर जोड़ें।'],
      'pdf-reader': ['PDF रीडर', 'हाई-DPI व्यूअर व नाइट मोड', 'थंबनेल, ज़ूम, शॉर्टकट और नाइट मोड के साथ शांत पठन।'],
      'invoice-studio': ['इनवॉइस स्टूडियो', 'साफ़ A4 इनवॉइस व रसीद PDF', 'लोगो, टैक्स और छूट के साथ तुरंत A4 इनवॉइस PDF बनाएँ।'],
      'image-optimizer': ['इमेज ऑप्टिमाइज़र', 'कन्वर्ट, क्रॉप और EXIF हटाएँ', 'WebP/JPEG/PNG बदलें, सोशल/पासपोर्ट क्रॉप करें और EXIF डेटा हटाएँ।'],
      'audio-studio': ['ऑडियो स्टूडियो', 'वीडियो से ऑडियो, ट्रिम व MP3', 'वीडियो से ऑडियो निकालें, वेवफ़ॉर्म पर काटें और MP3/WAV सेव करें।'],
      'screen-recorder': ['स्क्रीन रिकॉर्डर', 'स्क्रीन, टैब और माइक रिकॉर्ड', 'बिना इंस्टॉल किए स्क्रीन या वॉइस रिकॉर्ड करें और WebM/MP3 पाएँ।'],
      'ocr-studio': ['OCR स्टूडियो', 'इमेज व स्कैन PDF से टेक्स्ट', 'स्क्रीनशॉट, रसीद और स्कैन PDF से 100% लोकल टेक्स्ट निकालें।'],
      'data-studio': ['डेटा स्टूडियो', 'JSON, YAML, CSV, Diff व MD', 'JSON/YAML फ़ॉर्मेट, CSV टेबल, टेक्स्ट डिफ़ और लाइव Markdown एडिटर।'],
      'dev-studio': ['डेव स्टूडियो', 'JWT, Regex, Base64, कलर, Cron', 'Base64/URL, ऑफ़लाइन JWT, लाइव Regex, SHA-256, WCAG कंट्रास्ट और Cron।'],
      'qr-studio': ['QR व वाई-फ़ाई कार्ड', 'वेक्टर QR और प्रिंट कार्ड', 'SVG/PNG QR कोड और प्रिंट करने योग्य वाई-फ़ाई कार्ड बनाएँ।'],
      'whiteboard': ['व्हाइटबोर्ड और सिम्युलेटर', 'अनंत कैनवास, draw.io आकार और लाइव सिम', 'आकार, जुड़े हुए तीर, स्टिकी नोट्स, टेम्पलेट्स, लाइव ट्रैफ़िक सिमुलेशन और 60fps MP4 एक्सपोर्ट।'],
      'map-3d': ['3D मैप प्रिंट स्टूडियो', 'भूभाग, 3D इमारतें, सड़कें और जल → .STL', 'मानचित्र पर कोई भी क्षेत्र चुनें और 3D प्रिंटिंग के लिए .STL, .OBJ व मल्टी-कलर AMS पैक बनाएँ।'],
    },
  },
  zh: {
    nav_overview: '概览',
    nav_documents: '文档',
    nav_privacy: '隐私',
    nav_media: '媒体',
    nav_datadev: '数据与开发',
    nav_search: '搜索',
    nav_install: '安装应用',
    nav_local: '100% 本地',
    nav_offline: '可离线使用',
    rail_studios: '全部工作室',
    rail_recent: '最近使用',
    hero_eyebrow: '隐私优先 · 零上传',
    hero_title_1: '你的文件。',
    hero_title_2: '就在本地处理。',
    hero_sub: '17 个浏览器原生工作室，涵盖 3D 地图打印、无限白板、PDF、OCR、发票、录屏、永久打码、AES-256 加密、图片、音频、数据与开发者工具。极速、可离线、永久免费，文件绝不离开你的设备。',
    hero_cta_primary: '从图片转 PDF 开始',
    hero_cta_secondary: '浏览全部 15 个工具',
    drop_title: '拖放任意文件到此处 — 或按 {KEY} 粘贴',
    drop_sub: '支持 PDF、图片、视频、音频、JSON/CSV、ZIP 或 .sacvault · 本地自动打开',
    drop_btn: '选择文件',
    whats_new_pill: '新功能',
    whats_new_sub: '新增 3 个本地工作室',
    hero_hide: '隐藏简介',
    hero_about: '关于',
    hero_compact_meta: '500+ 工具 · 17 个工作室',
    shelf_recipes: '快捷流程',
    shelf_recipes_sub: '一键串联本地工作室',
    bento_title: '十七个工作室，一方宁静工作台。',
    bento_sub: '点击任意工作室或按 {KEY} 快速跳转。',
    open_studio: '打开',
    p1_t: '零服务器上传。',
    p1_d: '银行账单、证件与私人视频严格保留在浏览器内存中，绝不发送至云端。',
    p2_t: '本地极速响应。',
    p2_d: '无需排队上传，无需等待远程服务器，无文件数量限制或付费墙。',
    p3_t: '支持完全离线。',
    p3_d: '可安装为轻量级 PWA，在飞行模式或无网环境下照常运行。',
    footer_contact: '联系作者',
    footer_privacy: '隐私验证',
    footer_hire: '建站与托管',
    spotlight_ph: '搜索工具（如 ocr、2mb、发票、打码、jwt、wifi）…',
    privacy_title: '100% 本地隐私验证',
    privacy_sub: 'Sac-Norad 无任何后端服务器与文件上传接口。',
    privacy_tip: '提示：断开 Wi-Fi，亲自测试任意工作室。',
    privacy_done: '完成',
    contact_title: '联系我。',
    contact_sub: 'Sac-Norad 为独立开发项目，100% 运行在本地浏览器中。最快联系方式为 X、邮件或 GitHub。',
    contact_bug_t: '反馈问题',
    contact_bug_d: '请说明使用的工作室与复现步骤。请勿附带隐私文件，可提供示例文件。',
    contact_req_t: '建议新工具',
    contact_req_d: '缺少你需要的工具？描述使用场景，我会评估能否 100% 浏览器本地实现。',
    contact_hi_t: '打个招呼',
    contact_hi_d: '任何建议、想法或使用反馈，都非常欢迎。',
    contact_hire_badge: '欢迎开源协作',
    contact_hire_kicker: '开源与项目交流',
    contact_hire_t: '有兴趣一起交流或协作开发网页项目吗？',
    contact_hire_d: 'Sac-Norad 是一个个人非商业开源项目。非常欢迎开发者与创作者交流想法，共同探索简洁、隐私优先的本地浏览器工具。',
    contact_hire_p1: '开源工具',
    contact_hire_p2: '网页与界面设计',
    contact_hire_p3: '业余项目与灵感',
    contact_hire_email: '发送邮件 →',
    contact_hire_dm: '在 X 上交流',
    studios: {
      'images-to-pdf': ['图片转 PDF', '照片与扫描件生成 A4 PDF', '批量导入图片、拖拽排序、旋转并导出清晰 A4/Letter PDF。'],
      'pdf-studio': ['PDF 工作室', '合并、拆分、提取文本与图片', '合并多个 PDF、排序旋转、提取文本或导出为高清晰 PNG/JPG。'],
      'compress-studio': ['压缩工作室', '按 MB/KB 压缩 PDF 与 9 级 ZIP', '精准压缩 PDF 至目标体积，或本地创建与解压无损 ZIP。'],
      'redact-studio': ['永久涂黑', 'PDF 与图片敏感信息打码', '永久涂黑或像素化敏感信息，栅格化展平无法还原。'],
      'file-vault': ['文件保险箱 (AES-256)', '单文件与批量加密', '使用浏览器原生 AES-256-GCM 加密单个或多个文件再分享或备份。'],
      'pdf-sign': ['PDF 签名水印', '手写签名、水印与页码', '绘制或输入签名，自由拖拽定位，添加斜向水印与页码。'],
      'pdf-reader': ['PDF 阅读器', '高清阅读与夜间模式', '纯净高清阅读体验，支持缩略图、快捷键与夜间反色模式。'],
      'invoice-studio': ['发票工作室', '极简 A4 发票与收据 PDF', '支持 Logo、税率折扣与本地草稿保存，一键导出无水印 A4 PDF。'],
      'image-optimizer': ['图片优化', '转换、裁剪并清除 EXIF', '批量转 WebP/JPEG/PNG，提供社交/证件照裁剪并自动移除定位信息。'],
      'audio-studio': ['音频工作室', '视频提音、剪辑与 MP3/WAV', '从视频提取音轨，交互式波形裁剪并导出 MP3 或无损 WAV。'],
      'screen-recorder': ['录屏与录音', '免安装本地录制', '直接录制屏幕、标签页或语音备忘，导出 WebM 或送入音频工作室。'],
      'ocr-studio': ['OCR 文字识别', '图片与扫描 PDF 转文字', '基于本地 WebAssembly OCR，从截图、票据和扫描 PDF 提取可复制文本。'],
      'data-studio': ['数据工作室', 'JSON、YAML、CSV、对比与 MD', '格式化 JSON/YAML、CSV 与 Markdown 表格互转、行对比与实时 Markdown。'],
      'dev-studio': ['开发者工具', 'JWT、正则、Base64、配色与 Cron', '本地 JWT 解析、实时正则高亮、SHA-256/512、WCAG 对比度与 Cron 解析。'],
      'qr-studio': ['二维码与 Wi-Fi 卡', '矢量 SVG 二维码与打印卡片', '生成高清 SVG/PNG 二维码及可打印的极简家庭 Wi-Fi 卡片。'],
      'whiteboard': ['无限白板与流量模拟器', '无限画布、draw.io 图形与实时仿真', '自由绘制图形、自动吸附箭头、便签、架构模板、实时流量仿真并导出 60fps MP4。'],
      'map-3d': ['3D 地图打印工作室', '地形、3D 建筑、道路与水系 → .STL', '在地图上框选任意街区或山脉，本地生成可切片的封闭 .STL、.OBJ 及多色 AMS 套装。'],
    },
  },
  ja: {
    nav_overview: 'ホーム',
    nav_documents: 'ドキュメント',
    nav_privacy: 'プライバシー',
    nav_media: 'メディア',
    nav_datadev: 'データ・開発',
    nav_search: '検索',
    nav_install: 'アプリをインストール',
    nav_local: '100% ローカル',
    nav_offline: 'オフライン対応',
    rail_studios: 'スタジオ',
    rail_recent: '最近',
    hero_eyebrow: 'プライバシー設計 · アップロード不要',
    hero_title_1: 'あなたのファイル。',
    hero_title_2: 'すべてここで完結。',
    hero_sub: '3Dマップ印刷、ホワイトボード、PDF、OCR、請求書、画面録画、黒塗り、AES-256 暗号化、画像、音声、データ・開発向けの 17 スタジオをブラウザ内に集約。高速・オフライン対応・ずっと無料。',
    hero_cta_primary: '画像を PDF に変換する',
    hero_cta_secondary: '全 15 ツールを見る',
    drop_title: 'ファイルをドロップ — または {KEY} で貼り付け',
    drop_sub: 'PDF・画像・動画・音声・JSON/CSV・ZIP・.sacvault に対応 · ローカルで開きます',
    drop_btn: 'ファイルを選択',
    whats_new_pill: '新着',
    whats_new_sub: '3 つの新しいローカルスタジオ',
    hero_hide: '紹介を隠す',
    hero_about: '概要',
    hero_compact_meta: '500+ ツール・17 スタジオ',
    shelf_recipes: 'ワークフロー',
    shelf_recipes_sub: '1 クリックでスタジオ連携',
    bento_title: '17 のスタジオ。静かなワークスペース。',
    bento_sub: 'スタジオをクリック、または {KEY} で素早く移動できます。',
    open_studio: '開く',
    p1_t: 'サーバー送信ゼロ。',
    p1_d: '明細や身分証、個人動画はブラウザのメモリ内だけで処理され、クラウドへ送信されません。',
    p2_t: 'ローカルならではの速さ。',
    p2_d: 'アップロード待ちなし、回数制限なし、アカウント登録も不要です。',
    p3_t: '完全オフライン動作。',
    p3_d: '軽量 PWA としてインストールすれば、機内モードでもそのまま使えます。',
    footer_contact: 'お問い合わせ',
    footer_privacy: 'プライバシー証明',
    footer_hire: 'サイト制作・ホスティング',
    spotlight_ph: 'ツールを検索（例: ocr, 2mb, 請求書, 黒塗り, jwt, wifi）…',
    privacy_title: '100% ローカル処理の証明',
    privacy_sub: 'Sac-Norad にはバックエンドサーバーもアップロード先もありません。',
    privacy_tip: 'ヒント：Wi-Fi をオフにして任意のスタジオをお試しください。',
    privacy_done: '閉じる',
    contact_title: 'お問い合わせ。',
    contact_sub: 'Sac-Norad は個人開発で、100% ブラウザ内で動作します。X・メール・GitHub からお気軽にご連絡ください。',
    contact_bug_t: 'バグを報告',
    contact_bug_d: '利用したスタジオと状況を教えてください。個人情報を含むファイルは添付しないでください。',
    contact_req_t: 'スタジオをリクエスト',
    contact_req_d: '欲しい機能があれば教えてください。ブラウザ完結で実装できるか検討します。',
    contact_hi_t: 'メッセージを送る',
    contact_hi_d: '感想やアイデアなど、いつでも歓迎しています。',
    contact_hire_badge: 'コラボ歓迎',
    contact_hire_kicker: 'オープンソース & プロジェクト',
    contact_hire_t: 'Web プロジェクトでの交流やコラボに興味はありますか？',
    contact_hire_d: 'Sac-Norad は個人の非商用オープンソースプロジェクトです。プライバシー重視のシンプルなブラウザツールやアイデアについて、開発者・クリエイター同士の交流を歓迎しています。',
    contact_hire_p1: 'オープンソースツール',
    contact_hire_p2: 'Web & UI デザイン',
    contact_hire_p3: '個人開発・アイデア交換',
    contact_hire_email: 'メールを送る →',
    contact_hire_dm: 'X でつながる',
    studios: {
      'images-to-pdf': ['画像から PDF', '写真やスキャンを A4 PDF に', '画像を並べて回転し、A4・レターサイズの高精細 PDF を作成します。'],
      'pdf-studio': ['PDF スタジオ', '結合・分割・テキスト・画像化', 'PDF の結合や並び替え、テキスト抽出、PNG/JPG 画像出力に対応。'],
      'compress-studio': ['圧縮スタジオ', '目標 MB/KB 圧縮 & ZIP 作成', '指定サイズ以下に PDF を圧縮。無劣化 ZIP 作成・展開もローカル完結。'],
      'redact-studio': ['黒塗りスタジオ', 'PDF・写真の機密情報を完全消去', '口座番号や住所を完全に黒塗り・モザイク化し、復元不能にします。'],
      'file-vault': ['暗号化保管庫 (AES-256)', '単体・複数ファイル暗号化', '送信やバックアップ前に AES-256-GCM でファイルを安全にロック。'],
      'pdf-sign': ['PDF 署名・透かし', '署名・日付・透かし・ページ番号', '手書きや文字で署名を作成し、透かしやページ番号を配置できます。'],
      'pdf-reader': ['PDF リーダー', '高精細表示 & ナイトモード', 'サムネイルやショートカット、ナイトモード対応の静かなビューア。'],
      'invoice-studio': ['請求書スタジオ', 'ミニマルな A4 請求書・領収書', 'ロゴ・税率・割引計算とローカル保存に対応し、透かしなし PDF を出力。'],
      'image-optimizer': ['画像最適化', '変換・トリミング・EXIF 削除', 'WebP/JPEG/PNG 一括変換、SNS/証明写真比率切り抜き、位置情報自動削除。'],
      'audio-studio': ['オーディオスタジオ', '動画から音声抽出・トリム・MP3', '動画から音声を抽出し、波形トリミングして MP3 / WAV で保存。'],
      'screen-recorder': ['画面・マイク録画', 'インストール不要のローカル録画', '画面・タブ・音声メモをローカル録画し、WebM 保存や音声編集へ連携。'],
      'ocr-studio': ['OCR スタジオ', '画像・スキャン PDF から文字抽出', 'スクリーンショットや領収書、スキャン PDF からローカル WebAssembly OCR で文字抽出。'],
      'data-studio': ['データスタジオ', 'JSON・YAML・CSV・Diff・MD', 'JSON/YAML 整形、CSV/Markdown 表変換、差分比較、ライブ Markdown エディタ。'],
      'dev-studio': ['開発ツール', 'JWT・Regex・Base64・色・Cron', 'オフライン JWT 解析、正規表現、SHA-256/512、WCAG コントラスト、Cron 解析。'],
      'qr-studio': ['QR・Wi-Fi カード', 'SVG QR & 印刷用 Wi-Fi カード', '高精細な SVG/PNG QR コードと印刷できる Wi-Fi カードを作成。'],
      'whiteboard': ['ホワイトボード & シミュレーター', '無限キャンバス、図形 & ライブシミュレーション', '図形・接続矢印・付箋・テンプレート・トラフィック模擬と 60fps MP4 書き出しに対応。'],
      'map-3d': ['3D マップ印刷スタジオ', '地形・3D 建物・道路・水系 → .STL', '地図上の任意のエリアから 3D プリンタ用の .STL・.OBJ・マルチカラー AMS パックをローカル生成。'],
    },
  },
  fi: {
    nav_overview: 'Yleiskatsaus',
    nav_documents: 'Asiakirjat',
    nav_privacy: 'Tietosuoja',
    nav_media: 'Media',
    nav_datadev: 'Data & Dev',
    nav_search: 'Haku',
    nav_install: 'Asenna sovellus',
    nav_local: '100 % paikallinen',
    nav_offline: 'Valmis offline-käyttöön',
    rail_studios: 'Studiot',
    rail_recent: 'Viimeisimmät',
    hero_eyebrow: 'Yksityinen alusta alkaen · Ei latauksia palvelimelle',
    hero_title_1: 'Tiedostosi.',
    hero_title_2: 'Käsitelty juuri täällä.',
    hero_sub: 'Seitsemäntoista selainpohjaista studiota 3D-kartoille, valkotaululle, PDF-tiedostoille, OCR:lle, laskuille, näytön tallennukseen, peittämiseen, AES-256-salaukseen, kuville, äänelle sekä data- ja kehitystyökaluille. Nopea, offline-valmis ja aina ilmainen — tiedostosi eivät koskaan poistu laitteeltasi.',
    hero_cta_primary: 'Aloita: Kuvat PDF:ksi',
    hero_cta_secondary: 'Tutki kaikkia 15 työkalua',
    drop_title: 'Pudota mikä tahansa tiedosto tähän — tai liitä {KEY}',
    drop_sub: 'PDF, kuvat, video, ääni, JSON/CSV, ZIP tai .sacvault · Avautuu paikallisesti',
    drop_btn: 'Valitse tiedosto',
    whats_new_pill: 'Uutta',
    whats_new_sub: '3 uutta paikallista studiota',
    hero_hide: 'Piilota esittely',
    hero_about: 'Tietoja',
    hero_compact_meta: '500+ työkalua · 17 studiota',
    shelf_recipes: 'Työnkulut',
    shelf_recipes_sub: 'Ketjuta studioita yhdellä klikkauksella',
    bento_title: 'Seitsemäntoista studiota. Yksi rauhallinen työtila.',
    bento_sub: 'Napsauta mitä tahansa studiota tai paina {KEY} siirtyäksesi nopeasti.',
    open_studio: 'Avaa',
    p1_t: 'Ei palvelinlatauksia.',
    p1_d: 'Tiliotteet, henkilötodistukset ja videot pysyvät tiukasti selaimesi muistissa. Mitään ei lähetetä pilveen.',
    p2_t: 'Välitön paikallinen nopeus.',
    p2_d: 'Ei latausjonoja, ei etäpalvelimien odottelua eikä keinotekoisia tiedostorajoja tai maksumuureja.',
    p3_t: 'Toimii täysin offline-tilassa.',
    p3_d: 'Asenna kevyenä PWA-sovelluksena ja jatka työskentelyä lennoilla tai ilman verkkoyhteyttä.',
    footer_contact: 'Yhteystiedot',
    footer_privacy: 'Tietosuojatodistus',
    footer_hire: 'Verkkosivut & ylläpito',
    spotlight_ph: 'Hae työkaluja tai tehtäviä (esim. ocr, 2mb, lasku, peitä, jwt, wifi)…',
    privacy_title: '100 % paikallinen tietosuojatodistus',
    privacy_sub: 'Sac-Noradissa ei ole taustapalvelimia eikä tiedostojen latauspäätepisteitä.',
    privacy_tip: 'Vinkki: Katkaise Wi-Fi ja kokeile mitä tahansa studiota itse.',
    privacy_done: 'Valmis',
    contact_title: 'Ota yhteyttä.',
    contact_sub: 'Sac-Norad on itsenäisesti rakennettu ja toimii 100 % paikallisesti selaimessasi. Nopein tapa tavoittaa minut on X, sähköposti tai GitHub.',
    contact_bug_t: 'Ilmoita virheestä',
    contact_bug_d: 'Kerro mikä studio, mitä teit ja mitä tapahtui. Älä liitä yksityisiä tiedostoja — kuvaile ongelma tai lähetä harmiton näyte.',
    contact_req_t: 'Pyydä uutta studiota',
    contact_req_d: 'Puuttuuko tarvitsemasi työkalu? Kuvaile työnkulku, niin katson voiko sen toteuttaa 100 % paikallisesti selaimessa.',
    contact_hi_t: 'Lähetä terveisiä',
    contact_hi_d: 'Palaute, ideat tai tieto siitä, että Sac-Norad säästi aikaasi — aina mukava kuulla.',
    contact_hire_badge: 'Avoin yhteistyölle',
    contact_hire_kicker: 'Avoin lähdekoodi & projektit',
    contact_hire_t: 'Kiinnostaako yhteistyö web-projektin parissa?',
    contact_hire_d: 'Sac-Norad on henkilökohtainen, ei-kaupallinen avoimen lähdekoodin projekti. Keskustelen aina mielelläni kehittäjien ja tekijöiden kanssa ideoista ja selkeistä, yksityisyyttä kunnioittavista selaintyökaluista.',
    contact_hire_p1: 'Avoimen lähdekoodin työkalut',
    contact_hire_p2: 'Web- ja UI-suunnittelu',
    contact_hire_p3: 'Sivuprojektit ja ideat',
    contact_hire_email: 'Lähetä sähköpostia →',
    contact_hire_dm: 'Ota yhteyttä X:ssä',
    studios: {
      'images-to-pdf': ['Kuvat PDF:ksi', 'Kuvat ja skannaukset A4 / Letter PDF:ksi', 'Lisää kuvia tai skannauksia, järjestä vetämällä, käännä, valitse A4 tai Letter ja vie terävä PDF.'],
      'pdf-studio': ['PDF Studio', 'Yhdistä, jaa, teksti ja PDF → Kuvat', 'Yhdistä PDF-tiedostoja, järjestä tai käännä sivuja, pura teksti tai vie sivut terävinä PNG/JPG-kuvina.'],
      'compress-studio': ['Pakkausstudio', 'Tavoitekoko MB/KB PDF ja tason 9 ZIP', 'Pienennä PDF-tiedostot tarkkoihin MB/KB-rajoihin, tee häviötön siivous, pakkaa tason 9 ZIP tai pura paikallisesti.'],
      'redact-studio': ['Peittostudio', 'Pysyvä PDF- ja kuvapeitto', 'Peitä pysyvästi tai pikselöi arkaluontoiset tiedot PDF-tiedostoista tai kuvista — tasoitettu palauttamattomaksi.'],
      'file-vault': ['Tiedostoholvi (AES-256)', 'Yksittäis- ja eräsalaus', 'Salaa yksittäiset tiedostot tai tiedostopaketit AES-256-GCM-salasanasuojauksella ennen lähetystä tai varmuuskopiointia.'],
      'pdf-sign': ['PDF Allekirjoitus', 'Allekirjoitukset, vesileimat ja numerointi', 'Piirrä tai kirjoita allekirjoitus, vedä se mille tahansa sivulle ja lisää vesileimat tai sivunumerot.'],
      'pdf-reader': ['PDF Lukija', 'Tarkka lukija ja yötila', 'Häiriötön korkean tarkkuuden lukija pikkukuvilla, zoomauksella, pikanäppäimillä ja yötilalla.'],
      'invoice-studio': ['Laskustudio', 'Selkeät A4-laskut ja kuitit PDF:nä', 'Luo siistejä laskuja ja kuitteja logolla, vero- ja alennuslaskennalla, automaattitallennuksella ja A4 PDF -viennillä.'],
      'image-optimizer': ['Kuvan optimointi', 'Muunna, rajaa, skaalaa ja poista EXIF', 'Erämuunna WebP-, JPEG- ja PNG-kuvia, rajaa kuvasuhteisiin ja poista EXIF/GPS-metatiedot automaattisesti.'],
      'audio-studio': ['Äänistudio', 'Irrota videon ääni, leikkaa ja MP3/WAV', 'Irrota ääniraidat videoista tai muunna ääni MP3- tai häviöttömään WAV-muotoon aaltomuotoleikkurilla.'],
      'screen-recorder': ['Näytön ja mikrofonin tallennus', 'Näytön, välilehden ja äänen tallennus', 'Tallenna näyttö, välilehti tai äänimuistio paikallisesti ilman asennuksia ja siirrä suoraan Äänistudioon.'],
      'ocr-studio': ['OCR Studio', 'Kuva ja skannattu PDF tekstiksi', 'Pura kopioitava teksti kuvakaappauksista, kuiteista ja skannatuista PDF:istä 100 % paikallisesti WebAssembly OCR:llä.'],
      'data-studio': ['Datastudio', 'JSON, YAML, CSV, Diff ja Markdown', 'Muotoile JSON & YAML, muunna CSV ↔ JSON ↔ Markdown-taulukoita, vertaile eroja ja kirjoita Markdownia.'],
      'dev-studio': ['Kehitysstudio', 'JWT, Regex, Base64, Väri ja Cron', 'Offline Base64/URL, JWT-tarkastaja, live-Regex, SHA-256/512-tarkistussummat, WCAG-kontrasti ja Cron-selitin.'],
      'qr-studio': ['QR ja Wi-Fi-kortit', 'Vektori-QR ja tulostettavat Wi-Fi-kortit', 'Luo teräviä SVG/PNG QR-koodeja ja suunnittele minimalistisia tulostettavia Wi-Fi-kortteja vieraille.'],
      'whiteboard': ['Valkotaulu ja simulaattori', 'Ääretön kangas, draw.io-muodot ja simulaatio', 'Vapaamuotoinen valkotaulu muodoilla, sidotuilla nuolilla, tarralapuilla, live-simulaatiolla ja 60fps MP4-viennillä.'],
      'map-3d': ['3D-karttatulostusstudio', 'Maasto, 3D-rakennukset, tiet ja vesi → .STL', 'Valitse mikä tahansa kartta-alue ja vie 3D-tulostettavat .STL-, .OBJ- ja moniväriset AMS-paketit paikallisesti.'],
    },
  },
};

let activeLang = 'en';

export function getLang() {
  return activeLang;
}

export function getLocalizedTitle(route) {
  const dict = UI[activeLang] || UI.en;
  if (route === 'overview') return 'Sac-Norad — Local File Studio';
  if (route === 'contact') return `${dict.footer_contact} — Sac-Norad`;
  const st = dict.studios?.[route];
  return st ? `${st[0]} — Sac-Norad` : 'Sac-Norad — Local File Studio';
}

export function t(key) {
  return (UI[activeLang] && UI[activeLang][key]) || UI.en[key] || key;
}

export function applyLanguage(code, persist = true) {
  const meta = LANG_MAP.get(code) || LANG_MAP.get('en');
  activeLang = meta.code;
  const dict = UI[activeLang] || UI.en;

  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.rtl ? 'rtl' : 'ltr';

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, meta.code);
    } catch {
      // ignore storage errors
    }
  }

  const isApple = /(Mac|iPhone|iPod|iPad)/i.test(navigator.platform || navigator.userAgent || '');
  const pasteKey = isApple ? '⌘V' : 'Ctrl+V';
  const searchKey = isApple ? '⌘K' : 'Ctrl+K';

  // 1. Update all explicit [data-i18n] elements
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    let val = dict[key] ?? UI.en[key];
    if (!val) return;
    if (key === 'drop_title') val = val.replace('{KEY}', pasteKey);
    if (key === 'bento_sub') val = val.replace('{KEY}', searchKey);
    el.textContent = val;
  });

  // 2. Update Spotlight placeholder
  const spInput = document.getElementById('spotlight-input');
  if (spInput && dict.spotlight_ph) spInput.placeholder = dict.spotlight_ph;

  // 3. Update online/offline privacy pill text
  const privacyLabel = document.getElementById('privacy-label');
  if (privacyLabel) {
    privacyLabel.textContent = !navigator.onLine ? dict.nav_offline : dict.nav_local;
  }

  // 4. Update all 15 studios across Nav dropdowns, What's New, Bento Grid, and View Headers
  Object.entries(dict.studios || {}).forEach(([route, [name, shortDesc, longDesc]]) => {
    const navItem = document.querySelector(`.nav-drop-item[data-route="${route}"]`);
    if (navItem) {
      const nt = navItem.querySelector('.nav-drop-title');
      const ns = navItem.querySelector('.nav-drop-sub');
      if (nt) nt.textContent = name;
      if (ns) ns.textContent = shortDesc;
    }

    const wnCard = document.querySelector(`.whats-new-card[data-route="${route}"]`);
    if (wnCard) {
      const wt = wnCard.querySelector('.whats-new-title');
      const wd = wnCard.querySelector('.whats-new-desc');
      if (wt) wt.textContent = name;
      if (wd) wd.textContent = shortDesc;
    }

    const bento = document.querySelector(`.bento-card[data-route="${route}"]`);
    if (bento) {
      const bt = bento.querySelector('.bento-title');
      const bd = bento.querySelector('.bento-desc');
      const bf = bento.querySelector('.bento-footer > span:first-child');
      if (bt) bt.textContent = name;
      if (bd) bd.textContent = longDesc;
      if (bf) bf.textContent = `${dict.open_studio} ${name}`;
    }

    const viewHeader = document.querySelector(`#view-${route} .tool-header`);
    if (viewHeader) {
      const h1 = viewHeader.querySelector('h1');
      const p = viewHeader.querySelector('p');
      if (h1) h1.textContent = name;
      if (p) p.textContent = longDesc;
    }

    const railItem = document.querySelector(`#studio-rail .rail-item[data-route="${route}"]`);
    if (railItem) {
      railItem.setAttribute('aria-label', name);
      const rl = railItem.querySelector('.rail-label');
      if (rl) rl.textContent = name;
    }
  });

  // 4b. Apply deep studio-interior translations across all 15 studios
  applyDeepStudioTranslations(meta.code);

  // 5. Sync language button & menu checkmarks
  const codeEl = document.getElementById('lang-code');
  if (codeEl) codeEl.textContent = meta.short;
  document.querySelectorAll('#lang-menu .lang-option').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === meta.code);
  });

  // Update active route document.title
  const currentRoute = window.location.hash.replace(/^#/, '') || 'overview';
  document.title = getLocalizedTitle(currentRoute);
  window.dispatchEvent(new CustomEvent('sac-norad:lang', { detail: { lang: meta.code } }));
}

export function initI18n() {
  const wrap = document.getElementById('lang-switcher');
  const btn = document.getElementById('lang-btn');
  const menu = document.getElementById('lang-menu');

  if (menu) {
    menu.innerHTML = '';
    LANGUAGES.forEach((l) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'lang-option';
      item.dataset.lang = l.code;
      item.setAttribute('role', 'menuitem');
      item.innerHTML = `<span>${l.native}</span><span class="lang-tag">${l.short}</span>`;
      item.addEventListener('click', () => {
        applyLanguage(l.code, true);
        wrap?.classList.remove('open');
        btn?.setAttribute('aria-expanded', 'false');
      });
      menu.appendChild(item);
    });
  }

  function positionLangMenu() {
    if (!btn || !menu || !wrap?.classList.contains('open')) return;
    const rect = btn.getBoundingClientRect();
    const menuW = menu.offsetWidth || 184;
    const margin = 12;
    const isRtl = document.documentElement.dir === 'rtl';
    let left = isRtl ? rect.left : rect.right - menuW;
    left = Math.max(margin, Math.min(window.innerWidth - menuW - margin, left));
    const top = Math.min(window.innerHeight - 240, rect.bottom + 8);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(Math.max(52, top))}px`;
  }

  if (btn && wrap) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !wrap.classList.contains('open');
      document.querySelectorAll('.nav-group.open').forEach((g) => {
        g.classList.remove('open');
        g.querySelector('.nav-group-btn')?.setAttribute('aria-expanded', 'false');
      });
      document.getElementById('surface-switcher')?.classList.remove('open');
      document.getElementById('surface-toggle')?.setAttribute('aria-expanded', 'false');
      wrap.classList.toggle('open', willOpen);
      btn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) positionLangMenu();
    });

    window.addEventListener('resize', positionLangMenu);
    window.addEventListener('scroll', positionLangMenu, { passive: true });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#lang-switcher')) {
        wrap.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        wrap.classList.remove('open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // URL ?lang=xx takes priority, then saved localStorage, else English
  const urlLang = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
  const saved = (() => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  })();

  const initial = LANG_MAP.has(urlLang) ? urlLang : LANG_MAP.has(saved) ? saved : 'en';
  if (initial !== 'en') {
    applyLanguage(initial, Boolean(urlLang));
  } else {
    // Ensure checkmarks & code label match EN without mutating initial English DOM unnecessarily
    const codeEl = document.getElementById('lang-code');
    if (codeEl) codeEl.textContent = 'EN';
    document.querySelectorAll('#lang-menu .lang-option').forEach((b) => {
      b.classList.toggle('active', b.dataset.lang === 'en');
    });
  }
}
