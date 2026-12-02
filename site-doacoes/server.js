const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const cors = require('cors');
const authRoutes = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cors());

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

var storage = multer.diskStorage({
    destination: function(req, file, cb) {
        var uploadDir = path.join(__dirname, 'uploads');
        console.log('Upload dir:', uploadDir);
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
            console.log('Diretório criado:', uploadDir);
        }
        cb(null, uploadDir);
    },
    filename: function(req, file, cb) {
        console.log('Original filename:', file.originalname);
        console.log('Mimetype:', file.mimetype);
        var nomeUnico = Date.now() + '-' + file.originalname;
        console.log('Final filename:', nomeUnico);
        cb(null, nomeUnico);
    }
});

var upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: function(req, file, cb) {
        console.log('FileFilter mimetype:', file.mimetype);
        if (file.mimetype && file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Apenas imagens são permitidas'));
        }
    }
});

function verificarToken(req, res, next) {
    var authHeader = req.headers['authorization'];
    var token = null;
    
    if (authHeader && authHeader.indexOf('Bearer ') === 0) {
        token = authHeader.split(' ')[1];
    }
    
    if (!token) {
        return res.status(401).json({ erro: 'Token necessário' });
    }
    
    try {
        var jwt = require('jsonwebtoken');
        var usuario = jwt.verify(token, process.env.JWT_SECRET || 'segredo-padrao');
        req.usuario = usuario;
        next();
    } catch (err) {
        console.error('Erro ao verificar token:', err.message);
        return res.status(403).json({ erro: 'Token inválido' });
    }
}

app.use('/api/auth', authRoutes);

app.get('/api/doacoes', async function(req, res) {
    try {
        var result = await db.query('SELECT * FROM doacoes ORDER BY dataCriacao DESC');
        var doacoes = result.rows.map(function(row) {
            var dataStr = null;
            if (row.dataCriacao) {
                var d = new Date(row.dataCriacao);
                if (!isNaN(d.getTime())) {
                    dataStr = d.toISOString();
                } else {
                    dataStr = new Date().toISOString();
                }
            } else {
                dataStr = new Date().toISOString();
            }
            return {
                id: row.id,
                descricao: row.descricao,
                postador: row.postador,
                postadorId: row.postadorId,
                imagemPath: row.imagemPath,
                data: dataStr
            };
        });
        res.json(doacoes);
    } catch (err) {
        console.error('Erro ao listar doações:', err.message);
        res.status(500).json({ erro: 'Erro ao carregar doações' });
    }
});

app.post('/api/doacoes', function(req, res, next) {
    upload(req, res, function(err) {
        if (err) {
            console.error('Erro no upload:', err.message);
            return res.status(400).json({ erro: 'Erro ao fazer upload: ' + err.message });
        }
        next();
    });
}, verificarToken, async function(req, res) {
    console.log('Recebida nova doação');
    console.log('req.body:', req.body);
    console.log('req.file:', req.file);
    console.log('req.usuario:', req.usuario);
    
    var descricao = req.body.descricao;
    var imagemPath = (req.file && req.file.filename) ? req.file.filename : null;
    var postadorId = (req.usuario && req.usuario.id) ? req.usuario.id : null;
    var postador = (req.usuario && req.usuario.nome) ? req.usuario.nome : 'Anônimo';

    if (!descricao) {
        return res.status(400).json({ erro: 'Descrição é obrigatória' });
    }

    try {
        var result = await db.query(
            'INSERT INTO doacoes (descricao, postador, postadorId, imagemPath) VALUES ($1, $2, $3, $4) RETURNING *',
            [descricao, postador, postadorId, imagemPath]
        );

        var doacao = result.rows[0];
        console.log('Doação criada com sucesso, ID:', doacao.id);

        var dataStr = new Date().toISOString();
        if (doacao.dataCriacao) {
            var d = new Date(doacao.dataCriacao);
            if (!isNaN(d.getTime())) {
                dataStr = d.toISOString();
            }
        }

        res.status(201).json({
            id: doacao.id,
            descricao: doacao.descricao,
            postador: doacao.postador,
            postadorId: doacao.postadorId,
            imagemPath: doacao.imagemPath,
            data: dataStr
        });

    } catch (err) {
        console.error('Erro ao criar doação:', err.message);
        console.error('Stack:', err.stack);
        res.status(500).json({ erro: err.message || 'Erro interno do servidor' });
    }
});

app.use(express.static(path.join(__dirname, 'public')));

async function iniciarServidor() {
    try {
        console.log('Tentando conectar ao banco...');
        await db.query('SELECT 1');
        console.log('Conexão com banco estabelecida!');
        
        app.listen(PORT, '0.0.0.0', function() {
            console.log('=== SERVIDOR INICIADO ===');
            console.log('Porta: ' + PORT);
        });
    } catch (err) {
        console.error('ERRO AO CONECTAR AO BANCO:', err.message);
        console.error('Tentando novamente em 5 segundos...');
        setTimeout(iniciarServidor, 5000);
    }
}

iniciarServidor();