const express = require('express');
const path = require('path');
const https = require('https');
const http = require('http');
const { URL } = require('url');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => res.status(200).send('OK'));

app.get('/api/channels', (req, res) => {
    res.json([{ name: "Canal Domtvs", code: "domtvs" }]);
});

// API que consulta el reproductor
app.get('/api/resolve/:code', (req, res) => {
    if (req.params.code === 'domtvs') {
        const m3u8Url = 'http://domtvs.dyndns.tv:25461//live/luisaalvar/fnQK9rpkjXrQ/633147.m3u8';
        
        // Enviamos la petición al proxy interno de Render, NO a Cloudflare
        const proxyUrl = `/proxy?url=${encodeURIComponent(m3u8Url)}`;
        
        return res.json({ url: proxyUrl, isHls: true });
    }
    res.status(404).json({ error: 'Canal no encontrado' });
});

// PROXY INTERNO DE RENDER
app.get('/proxy', (req, res) => {
    const targetUrl = req.query.url;
    if (!targetUrl) return res.status(400).send('Missing url');

    const parsedUrl = new URL(targetUrl);
    const client = parsedUrl.protocol === 'https:' ? https : http;

    const options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'GET',
        headers: {
            'User-Agent': 'VLC/3.0.18 LibVLC/3.0.18', 
            'Accept': '*/*'
        }
    };

    const proxyReq = client.request(options, (proxyRes) => {
        // Seguimos redirecciones si el servidor IPTV las hace
        if (proxyRes.statusCode >= 300 && proxyRes.statusCode < 400 && proxyRes.headers.location) {
            return res.redirect(`/proxy?url=${encodeURIComponent(proxyRes.headers.location)}`);
        }

        if (proxyRes.statusCode !== 200) {
            return res.status(proxyRes.statusCode).send('Error del origen IPTV');
        }

        const contentType = proxyRes.headers['content-type'] || '';
        res.setHeader('Access-Control-Allow-Origin', '*');

        if (contentType.includes('video') || targetUrl.includes('.ts')) {
            res.setHeader('Content-Type', contentType || 'video/mp2t');
            return proxyRes.pipe(res);
        }

        let body = '';
        proxyRes.on('data', chunk => body += chunk);
        proxyRes.on('end', () => {
            const baseUrl = `${parsedUrl.protocol}//${parsedUrl.host}${parsedUrl.pathname.substring(0, parsedUrl.pathname.lastIndexOf('/') + 1)}`;
            
            const rewritten = body.replace(/^(?!#)(.+)$/gm, (match) => {
                const trimmed = match.trim();
                if (!trimmed) return match;
                let absoluteUrl = trimmed.startsWith('http') ? trimmed : new URL(trimmed, baseUrl).href;
                return `/proxy?url=${encodeURIComponent(absoluteUrl)}`;
            });

            res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
            res.send(rewritten);
        });
    });

    proxyReq.on('error', (err) => res.status(500).send('Proxy Error'));
    proxyReq.end();
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor escuchando en http://0.0.0.0:${PORT}`);
});
