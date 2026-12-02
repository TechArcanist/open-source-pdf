/* Open Source PDF — interface translation (site shell, categories and common buttons).
   Tool names and descriptions stay in English. For those, your browser's built-in page translation works well. */
'use strict';
const LANGS = [['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português'], ['hi', 'हिन्दी'], ['ar', 'العربية'], ['zh', '中文']];
const I18N = {
  es: {
    'All tools': 'Todas las herramientas', 'About': 'Acerca de', 'Free · Open source · Private': 'Gratis · Código abierto · Privado', 'Every PDF tool you need,': 'Todas las herramientas PDF que necesitas,', 'right in your browser.': 'directamente en tu navegador.',
    'Merge, split, compress, convert, edit, OCR, sign, protect and unlock PDFs. No uploads, no sign-up, no limits, no watermarks. Your files never leave your device.': 'Une, divide, comprime, convierte, edita, aplica OCR, firma, protege y desbloquea PDFs. Sin subidas, sin registro, sin límites, sin marcas de agua. Tus archivos nunca salen de tu dispositivo.',
    'Search tools — try “merge”, “jpg”, “word”, “password”…': 'Buscar herramientas — prueba “unir”, “jpg”, “word”, “contraseña”…', 'No tool matches that search. Try another word.': 'Ninguna herramienta coincide. Prueba con otra palabra.',
    '100% private': '100 % privado', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.': 'Todo se procesa localmente con WebAssembly y JavaScript. Nunca se envía nada a un servidor.',
    'No limits': 'Sin límites', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.': 'Sin límite de tamaño, sin cuotas diarias, sin marcas de agua, sin cuenta, sin anuncios.',
    'Fast & offline-friendly': 'Rápido y funciona sin conexión', 'No upload or download wait. Once loaded, most tools keep working without a connection.': 'Sin esperas de subida o descarga. Una vez cargada, la mayoría de herramientas funciona sin conexión.',
    'Open source': 'Código abierto', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.': 'Licencia MIT. Lee el código, haz un fork y alójalo en GitHub Pages en un minuto.',
    '← All tools': '← Todas las herramientas', 'or <u>click to browse</u>': 'o <u>haz clic para elegir</u>', 'Clear': 'Borrar', 'Drop files here': 'Suelta los archivos aquí', 'Drop a file here': 'Suelta un archivo aquí',
    '© Open Source PDF · MIT License': '© Open Source PDF · Licencia MIT', 'Made with ♥ for the open web · Files never leave your device': 'Hecho con ♥ para la web abierta · Tus archivos nunca salen de tu dispositivo',
    'AI (free, on-device)': 'IA (gratis, en tu dispositivo)', 'Organize': 'Organizar', 'Optimize': 'Optimizar', 'Convert to PDF': 'Convertir a PDF', 'Convert from PDF': 'Convertir desde PDF', 'Edit & Annotate': 'Editar y anotar', 'Analyze & Extract': 'Analizar y extraer', 'Security': 'Seguridad', 'Text & Office': 'Texto y oficina', 'QR, Barcode & Images': 'QR, códigos de barras e imágenes',
    '✔ Done!': '✔ ¡Listo!', '👁 Preview': '👁 Vista previa', '⬇ Download': '⬇ Descargar', '⬇ Download all (ZIP)': '⬇ Descargar todo (ZIP)', 'Choose a tool…': 'Elige una herramienta…', '➜ Keep going': '➜ Continuar', 'Send this result straight into another tool — no re-uploading': 'Envía este resultado directamente a otra herramienta, sin volver a subirlo', '🔍 Compare quality': '🔍 Comparar calidad',
  },
  fr: {
    'All tools': 'Tous les outils', 'About': 'À propos', 'Free · Open source · Private': 'Gratuit · Open source · Privé', 'Every PDF tool you need,': 'Tous les outils PDF dont vous avez besoin,', 'right in your browser.': 'directement dans votre navigateur.',
    'Merge, split, compress, convert, edit, OCR, sign, protect and unlock PDFs. No uploads, no sign-up, no limits, no watermarks. Your files never leave your device.': 'Fusionnez, divisez, compressez, convertissez, modifiez, reconnaissez le texte, signez, protégez et déverrouillez vos PDF. Sans envoi, sans inscription, sans limite, sans filigrane. Vos fichiers ne quittent jamais votre appareil.',
    'Search tools — try “merge”, “jpg”, “word”, “password”…': 'Rechercher un outil — essayez « fusionner », « jpg », « word », « mot de passe »…', 'No tool matches that search. Try another word.': 'Aucun outil ne correspond. Essayez un autre mot.',
    '100% private': '100 % privé', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.': 'Tout est traité localement avec WebAssembly et JavaScript. Rien n’est jamais envoyé à un serveur.',
    'No limits': 'Sans limites', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.': 'Pas de limite de taille, pas de quota quotidien, pas de filigrane, pas de compte, pas de publicité.',
    'Fast & offline-friendly': 'Rapide et utilisable hors ligne', 'No upload or download wait. Once loaded, most tools keep working without a connection.': 'Aucune attente d’envoi ou de téléchargement. Une fois chargée, la plupart des outils fonctionnent sans connexion.',
    'Open source': 'Open source', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.': 'Licence MIT. Lisez le code, forkez-le, hébergez-le sur GitHub Pages en une minute.',
    '← All tools': '← Tous les outils', 'or <u>click to browse</u>': 'ou <u>cliquez pour parcourir</u>', 'Clear': 'Effacer', 'Drop files here': 'Déposez vos fichiers ici', 'Drop a file here': 'Déposez un fichier ici',
    '© Open Source PDF · MIT License': '© Open Source PDF · Licence MIT', 'Made with ♥ for the open web · Files never leave your device': 'Fait avec ♥ pour le web ouvert · Vos fichiers ne quittent jamais votre appareil',
    'AI (free, on-device)': 'IA (gratuite, sur votre appareil)', 'Organize': 'Organiser', 'Optimize': 'Optimiser', 'Convert to PDF': 'Convertir en PDF', 'Convert from PDF': 'Convertir depuis PDF', 'Edit & Annotate': 'Modifier et annoter', 'Analyze & Extract': 'Analyser et extraire', 'Security': 'Sécurité', 'Text & Office': 'Texte et bureautique', 'QR, Barcode & Images': 'QR, codes-barres et images',
    '✔ Done!': '✔ Terminé !', '👁 Preview': '👁 Aperçu', '⬇ Download': '⬇ Télécharger', '⬇ Download all (ZIP)': '⬇ Tout télécharger (ZIP)', 'Choose a tool…': 'Choisir un outil…', '➜ Keep going': '➜ Continuer', 'Send this result straight into another tool — no re-uploading': 'Envoyez ce résultat directement vers un autre outil, sans le renvoyer', '🔍 Compare quality': '🔍 Comparer la qualité',
  },
  de: {
    'All tools': 'Alle Werkzeuge', 'About': 'Über uns', 'Free · Open source · Private': 'Kostenlos · Open Source · Privat', 'Every PDF tool you need,': 'Alle PDF-Werkzeuge, die Sie brauchen,', 'right in your browser.': 'direkt in Ihrem Browser.',
    'Merge, split, compress, convert, edit, OCR, sign, protect and unlock PDFs. No uploads, no sign-up, no limits, no watermarks. Your files never leave your device.': 'PDFs zusammenfügen, teilen, komprimieren, konvertieren, bearbeiten, per OCR erkennen, signieren, schützen und entsperren. Kein Upload, keine Anmeldung, keine Limits, keine Wasserzeichen. Ihre Dateien verlassen nie Ihr Gerät.',
    'Search tools — try “merge”, “jpg”, “word”, “password”…': 'Werkzeuge suchen — z. B. „zusammenfügen“, „jpg“, „word“, „Passwort“…', 'No tool matches that search. Try another word.': 'Kein Werkzeug passt zur Suche. Versuchen Sie ein anderes Wort.',
    '100% private': '100 % privat', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.': 'Die gesamte Verarbeitung erfolgt lokal mit WebAssembly und JavaScript. Es wird nie etwas an einen Server gesendet.',
    'No limits': 'Keine Limits', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.': 'Keine Größenbegrenzung, keine Tageskontingente, keine Wasserzeichen, kein Konto, keine Werbung.',
    'Fast & offline-friendly': 'Schnell und offline nutzbar', 'No upload or download wait. Once loaded, most tools keep working without a connection.': 'Keine Wartezeit für Up- oder Download. Einmal geladen, funktionieren die meisten Werkzeuge ohne Verbindung.',
    'Open source': 'Open Source', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.': 'MIT-Lizenz. Code lesen, forken und in einer Minute selbst auf GitHub Pages hosten.',
    '← All tools': '← Alle Werkzeuge', 'or <u>click to browse</u>': 'oder <u>zum Auswählen klicken</u>', 'Clear': 'Zurücksetzen', 'Drop files here': 'Dateien hier ablegen', 'Drop a file here': 'Datei hier ablegen',
    '© Open Source PDF · MIT License': '© Open Source PDF · MIT-Lizenz', 'Made with ♥ for the open web · Files never leave your device': 'Mit ♥ für das offene Web gemacht · Dateien verlassen nie Ihr Gerät',
    'AI (free, on-device)': 'KI (kostenlos, auf dem Gerät)', 'Organize': 'Organisieren', 'Optimize': 'Optimieren', 'Convert to PDF': 'In PDF umwandeln', 'Convert from PDF': 'Aus PDF umwandeln', 'Edit & Annotate': 'Bearbeiten & Kommentieren', 'Analyze & Extract': 'Analysieren & Extrahieren', 'Security': 'Sicherheit', 'Text & Office': 'Text & Büro', 'QR, Barcode & Images': 'QR, Barcode & Bilder',
    '✔ Done!': '✔ Fertig!', '👁 Preview': '👁 Vorschau', '⬇ Download': '⬇ Herunterladen', '⬇ Download all (ZIP)': '⬇ Alles herunterladen (ZIP)', 'Choose a tool…': 'Werkzeug wählen…', '➜ Keep going': '➜ Weitermachen', 'Send this result straight into another tool — no re-uploading': 'Dieses Ergebnis direkt an ein anderes Werkzeug senden — ohne erneuten Upload', '🔍 Compare quality': '🔍 Qualität vergleichen',
  },
  pt: {
    'All tools': 'Todas as ferramentas', 'About': 'Sobre', 'Free · Open source · Private': 'Grátis · Código aberto · Privado', 'Every PDF tool you need,': 'Todas as ferramentas de PDF de que você precisa,', 'right in your browser.': 'direto no seu navegador.',
    'Merge, split, compress, convert, edit, OCR, sign, protect and unlock PDFs. No uploads, no sign-up, no limits, no watermarks. Your files never leave your device.': 'Una, divida, comprima, converta, edite, aplique OCR, assine, proteja e desbloqueie PDFs. Sem uploads, sem cadastro, sem limites, sem marcas d’água. Seus arquivos nunca saem do seu dispositivo.',
    'Search tools — try “merge”, “jpg”, “word”, “password”…': 'Buscar ferramentas — tente “unir”, “jpg”, “word”, “senha”…', 'No tool matches that search. Try another word.': 'Nenhuma ferramenta corresponde. Tente outra palavra.',
    '100% private': '100% privado', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.': 'Todo o processamento é local, com WebAssembly e JavaScript. Nada é enviado a um servidor.',
    'No limits': 'Sem limites', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.': 'Sem limite de tamanho, sem cotas diárias, sem marcas d’água, sem conta, sem anúncios.',
    'Fast & offline-friendly': 'Rápido e funciona offline', 'No upload or download wait. Once loaded, most tools keep working without a connection.': 'Sem espera de upload ou download. Depois de carregada, a maioria das ferramentas funciona sem conexão.',
    'Open source': 'Código aberto', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.': 'Licença MIT. Leia o código, faça um fork e hospede no GitHub Pages em um minuto.',
    '← All tools': '← Todas as ferramentas', 'or <u>click to browse</u>': 'ou <u>clique para escolher</u>', 'Clear': 'Limpar', 'Drop files here': 'Solte os arquivos aqui', 'Drop a file here': 'Solte um arquivo aqui',
    '© Open Source PDF · MIT License': '© Open Source PDF · Licença MIT', 'Made with ♥ for the open web · Files never leave your device': 'Feito com ♥ para a web aberta · Seus arquivos nunca saem do seu dispositivo',
    'AI (free, on-device)': 'IA (grátis, no seu dispositivo)', 'Organize': 'Organizar', 'Optimize': 'Otimizar', 'Convert to PDF': 'Converter para PDF', 'Convert from PDF': 'Converter de PDF', 'Edit & Annotate': 'Editar e anotar', 'Analyze & Extract': 'Analisar e extrair', 'Security': 'Segurança', 'Text & Office': 'Texto e escritório', 'QR, Barcode & Images': 'QR, código de barras e imagens',
    '✔ Done!': '✔ Pronto!', '👁 Preview': '👁 Pré-visualizar', '⬇ Download': '⬇ Baixar', '⬇ Download all (ZIP)': '⬇ Baixar tudo (ZIP)', 'Choose a tool…': 'Escolha uma ferramenta…', '➜ Keep going': '➜ Continuar', 'Send this result straight into another tool — no re-uploading': 'Envie este resultado direto para outra ferramenta, sem novo upload', '🔍 Compare quality': '🔍 Comparar qualidade',
  },
  hi: {
    'All tools': 'सभी टूल', 'About': 'परिचय', 'Free · Open source · Private': 'मुफ़्त · ओपन सोर्स · निजी', 'Every PDF tool you need,': 'आपको जो भी PDF टूल चाहिए,', 'right in your browser.': 'सीधे आपके ब्राउज़र में।',
    'Merge, split, compress, convert, edit, OCR, sign, protect and unlock PDFs. No uploads, no sign-up, no limits, no watermarks. Your files never leave your device.': 'PDF को जोड़ें, बाँटें, छोटा करें, बदलें, संपादित करें, OCR करें, हस्ताक्षर करें, सुरक्षित करें और अनलॉक करें। कोई अपलोड नहीं, कोई साइन-अप नहीं, कोई सीमा नहीं, कोई वॉटरमार्क नहीं। आपकी फ़ाइलें कभी आपके डिवाइस से बाहर नहीं जातीं।',
    'Search tools — try “merge”, “jpg”, “word”, “password”…': 'टूल खोजें — “merge”, “jpg”, “word”, “password” आज़माएँ…', 'No tool matches that search. Try another word.': 'कोई टूल नहीं मिला। कोई और शब्द आज़माएँ।',
    '100% private': '100% निजी', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.': 'सारी प्रोसेसिंग WebAssembly और JavaScript से आपके डिवाइस पर होती है। सर्वर को कुछ नहीं भेजा जाता।',
    'No limits': 'कोई सीमा नहीं', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.': 'फ़ाइल आकार की सीमा नहीं, दैनिक कोटा नहीं, वॉटरमार्क नहीं, खाता नहीं, विज्ञापन नहीं।',
    'Fast & offline-friendly': 'तेज़ और ऑफ़लाइन भी', 'No upload or download wait. Once loaded, most tools keep working without a connection.': 'अपलोड या डाउनलोड का इंतज़ार नहीं। एक बार लोड होने पर ज़्यादातर टूल बिना इंटरनेट के चलते हैं।',
    'Open source': 'ओपन सोर्स', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.': 'MIT लाइसेंस। कोड पढ़ें, फ़ोर्क करें और एक मिनट में GitHub Pages पर होस्ट करें।',
    '← All tools': '← सभी टूल', 'or <u>click to browse</u>': 'या <u>चुनने के लिए क्लिक करें</u>', 'Clear': 'साफ़ करें', 'Drop files here': 'फ़ाइलें यहाँ छोड़ें', 'Drop a file here': 'फ़ाइल यहाँ छोड़ें',
    '© Open Source PDF · MIT License': '© Open Source PDF · MIT लाइसेंस', 'Made with ♥ for the open web · Files never leave your device': 'खुले वेब के लिए ♥ से बनाया · फ़ाइलें कभी आपके डिवाइस से बाहर नहीं जातीं',
    'AI (free, on-device)': 'AI (मुफ़्त, डिवाइस पर)', 'Organize': 'व्यवस्थित करें', 'Optimize': 'ऑप्टिमाइज़ करें', 'Convert to PDF': 'PDF में बदलें', 'Convert from PDF': 'PDF से बदलें', 'Edit & Annotate': 'संपादन और टिप्पणी', 'Analyze & Extract': 'विश्लेषण और निकालें', 'Security': 'सुरक्षा', 'Text & Office': 'टेक्स्ट और ऑफ़िस', 'QR, Barcode & Images': 'QR, बारकोड और चित्र',
    '✔ Done!': '✔ हो गया!', '👁 Preview': '👁 पूर्वावलोकन', '⬇ Download': '⬇ डाउनलोड', '⬇ Download all (ZIP)': '⬇ सब डाउनलोड करें (ZIP)', 'Choose a tool…': 'टूल चुनें…', '➜ Keep going': '➜ आगे बढ़ें', 'Send this result straight into another tool — no re-uploading': 'इस नतीजे को सीधे दूसरे टूल में भेजें — दोबारा अपलोड नहीं', '🔍 Compare quality': '🔍 गुणवत्ता की तुलना',
  },
  ar: {
    'All tools': 'كل الأدوات', 'About': 'حول', 'Free · Open source · Private': 'مجاني · مفتوح المصدر · خاص', 'Every PDF tool you need,': 'كل أدوات PDF التي تحتاجها،', 'right in your browser.': 'مباشرة في متصفحك.',
    'Merge, split, compress, convert, edit, OCR, sign, protect and unlock PDFs. No uploads, no sign-up, no limits, no watermarks. Your files never leave your device.': 'ادمج ملفات PDF وقسّمها وضغطها وحوّلها وعدّلها وطبّق التعرف الضوئي ووقّعها واحمِها وافتح قفلها. بلا رفع ملفات ولا تسجيل ولا حدود ولا علامات مائية. ملفاتك لا تغادر جهازك أبدًا.',
    'Search tools — try “merge”, “jpg”, “word”, “password”…': 'ابحث عن أداة — جرّب «دمج» أو «jpg» أو «word» أو «كلمة المرور»…', 'No tool matches that search. Try another word.': 'لا توجد أداة مطابقة. جرّب كلمة أخرى.',
    '100% private': 'خصوصية 100%', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.': 'تتم المعالجة بالكامل على جهازك باستخدام WebAssembly وJavaScript. لا يُرسل شيء إلى أي خادم.',
    'No limits': 'بلا حدود', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.': 'لا حد لحجم الملف ولا حصص يومية ولا علامات مائية ولا حساب ولا إعلانات.',
    'Fast & offline-friendly': 'سريع ويعمل دون إنترنت', 'No upload or download wait. Once loaded, most tools keep working without a connection.': 'لا انتظار للرفع أو التنزيل. بعد التحميل تعمل معظم الأدوات دون اتصال.',
    'Open source': 'مفتوح المصدر', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.': 'رخصة MIT. اقرأ الشيفرة وانسخها واستضفها على GitHub Pages في دقيقة.',
    '← All tools': '← كل الأدوات', 'or <u>click to browse</u>': 'أو <u>انقر للاختيار</u>', 'Clear': 'مسح', 'Drop files here': 'أفلت الملفات هنا', 'Drop a file here': 'أفلت ملفًا هنا',
    '© Open Source PDF · MIT License': '© Open Source PDF · رخصة MIT', 'Made with ♥ for the open web · Files never leave your device': 'صُنع بـ ♥ من أجل الويب المفتوح · ملفاتك لا تغادر جهازك',
    'AI (free, on-device)': 'ذكاء اصطناعي (مجاني، على جهازك)', 'Organize': 'تنظيم', 'Optimize': 'تحسين', 'Convert to PDF': 'تحويل إلى PDF', 'Convert from PDF': 'تحويل من PDF', 'Edit & Annotate': 'تحرير وتعليق', 'Analyze & Extract': 'تحليل واستخراج', 'Security': 'الأمان', 'Text & Office': 'نصوص ومكتب', 'QR, Barcode & Images': 'QR وباركود وصور',
    '✔ Done!': '✔ تم!', '👁 Preview': '👁 معاينة', '⬇ Download': '⬇ تنزيل', '⬇ Download all (ZIP)': '⬇ تنزيل الكل (ZIP)', 'Choose a tool…': 'اختر أداة…', '➜ Keep going': '➜ تابع', 'Send this result straight into another tool — no re-uploading': 'أرسل هذه النتيجة مباشرة إلى أداة أخرى دون إعادة رفعها', '🔍 Compare quality': '🔍 مقارنة الجودة',
  },
  zh: {
    'All tools': '所有工具', 'About': '关于', 'Free · Open source · Private': '免费 · 开源 · 私密', 'Every PDF tool you need,': '你需要的所有 PDF 工具，', 'right in your browser.': '就在你的浏览器里。',
    'Merge, split, compress, convert, edit, OCR, sign, protect and unlock PDFs. No uploads, no sign-up, no limits, no watermarks. Your files never leave your device.': '合并、拆分、压缩、转换、编辑、OCR 识别、签名、加密和解锁 PDF。无需上传、无需注册、没有限制、没有水印。你的文件永远不会离开你的设备。',
    'Search tools — try “merge”, “jpg”, “word”, “password”…': '搜索工具 — 试试“合并”“jpg”“word”“密码”…', 'No tool matches that search. Try another word.': '没有匹配的工具，换个词试试。',
    '100% private': '100% 私密', 'All processing happens locally with WebAssembly and JavaScript. Nothing is ever sent to a server.': '所有处理都通过 WebAssembly 和 JavaScript 在本地完成，不会向服务器发送任何内容。',
    'No limits': '没有限制', 'No file-size caps, no daily quotas, no watermarks, no account, no ads.': '没有文件大小限制、没有每日配额、没有水印、无需账号、没有广告。',
    'Fast & offline-friendly': '快速，支持离线', 'No upload or download wait. Once loaded, most tools keep working without a connection.': '无需等待上传或下载。加载后，大多数工具无需联网也能使用。',
    'Open source': '开源', 'MIT licensed. Read the code, fork it, self-host it on GitHub Pages in a minute.': 'MIT 许可证。可查看代码、复刻，并在一分钟内部署到 GitHub Pages。',
    '← All tools': '← 所有工具', 'or <u>click to browse</u>': '或<u>点击选择文件</u>', 'Clear': '清除', 'Drop files here': '将文件拖到这里', 'Drop a file here': '将文件拖到这里',
    '© Open Source PDF · MIT License': '© Open Source PDF · MIT 许可证', 'Made with ♥ for the open web · Files never leave your device': '用 ♥ 为开放网络打造 · 文件不会离开你的设备',
    'AI (free, on-device)': 'AI（免费，本地运行）', 'Organize': '整理', 'Optimize': '优化', 'Convert to PDF': '转换为 PDF', 'Convert from PDF': '从 PDF 转换', 'Edit & Annotate': '编辑与批注', 'Analyze & Extract': '分析与提取', 'Security': '安全', 'Text & Office': '文本与办公', 'QR, Barcode & Images': '二维码、条码与图片',
    '✔ Done!': '✔ 完成！', '👁 Preview': '👁 预览', '⬇ Download': '⬇ 下载', '⬇ Download all (ZIP)': '⬇ 全部下载（ZIP）', 'Choose a tool…': '选择工具…', '➜ Keep going': '➜ 继续', 'Send this result straight into another tool — no re-uploading': '将此结果直接发送到其他工具，无需重新上传', '🔍 Compare quality': '🔍 对比质量',
  },
};
let LANG = localStorage.getItem('osp-lang') || ((navigator.language || 'en').slice(0, 2));
if (!LANGS.some(l => l[0] === LANG)) LANG = 'en';
const tr = s => (I18N[LANG] && I18N[LANG][s]) || s;
function applyI18n() {
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(e => { e.dataset.src ??= e.textContent; e.textContent = tr(e.dataset.src); });
  document.querySelectorAll('[data-i18n-html]').forEach(e => { e.dataset.src ??= e.innerHTML; e.innerHTML = tr(e.dataset.src); });
  document.querySelectorAll('[data-i18n-ph]').forEach(e => { e.dataset.src ??= e.placeholder; e.placeholder = tr(e.dataset.src); });
}
