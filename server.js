const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Servir los archivos estáticos (el reproductor HTML)
app.use(express.static(path.join(__dirname, 'public')));

// Ruta de salud (obligatoria para que Render no se queje)
app.get('/health', (req, res) => res.status(200).send('OK'));

// Lista de canales
app.get('/api/channels', (req, res) => {
    res.json([{ name: "Canal Domtvs", code: "domtvs" }]);
});

// API que consulta el reproductor
app.get('/api/resolve/:code', (req, res) => {
    if (req.params.code === 'domtvs') {
        const m3u8Url = 'http://domtvs.dyndns.tv:25461//live/luisaalvar/fnQK9rpkjXrQ/633147.m3u8';
        
        // ¡AQUÍ CONECTAMOS CON CLOUDFLARE!
        const cloudflareWorkerUrl = 'https://hls-proxy.entretenimientogaran.workers.dev';
        const finalUrl = `${cloudflareWorkerUrl}/?url=${encodeURIComponent(m3u8Url)}`;
        
        return res.json({ url: finalUrl, isHls: true });
    }
    res.status(404).json({ error: 'Canal no encontrado' });
});

// Iniciar el servidor
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor escuchando en http://0.0.0.0:${PORT}`);
});
