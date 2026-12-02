const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./database');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 10, 
    message: 'Muitas tentativas. Tente novamente em 15 minutos.'
});

router.post('/cadastro', async (req, res) => {
    const { nome, email, senha } = req.body;

    if (!nome || !email || !senha) {
        return res.status(400).json({ erro: 'Nome, email e senha são obrigatórios' });
    }
    if (senha.length < 6) {
        return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres' });
    }

    try {
        const { rows: usuarios } = await db.query(
            'SELECT * FROM usuarios WHERE email = $1', [email]
        );

        if (usuarios.length > 0) {
            return res.status(409).json({ erro: 'Este email já está cadastrado' });
        }

        const salt = await bcrypt.genSalt(10);
        const senhaCriptografada = await bcrypt.hash(senha, salt);

        const result = await db.query(
            'INSERT INTO usuarios (nome, email, senha) VALUES ($1, $2, $3) RETURNING id, nome, email',
            [nome, email, senhaCriptografada]
        );

        const usuario = result.rows[0];

        const token = jwt.sign(
            { id: usuario.id, email: usuario.email },
            process.env.JWT_SECRET || 'segredo-padrao',
            { expiresIn: '7d' }
        );

        res.status(201).json({
            mensagem: 'Usuário cadastrado com sucesso!',
            token,
            usuario
        });
    } catch (erro) {
        console.error('Erro no cadastro:', erro);
        res.status(500).json({ erro: 'Erro no servidor' });
    }
});

router.post('/login', loginLimiter, async (req, res) => {
    const { email, senha } = req.body;

    if (!email || !senha) {
        return res.status(400).json({ erro: 'Email e senha são obrigatórios' });
    }

    try {
        const { rows: usuarios } = await db.query(
            'SELECT * FROM usuarios WHERE email = $1', [email]
        );

        if (usuarios.length === 0) {
            return res.status(401).json({ erro: 'Email ou senha incorretos' });
        }

        const usuario = usuarios[0];

        const senhasIguais = await bcrypt.compare(senha, usuario.senha);
        if (!senhasIguais) {
            return res.status(401).json({ erro: 'Email ou senha incorretos' });
        }

        const token = jwt.sign(
            { id: usuario.id, email: usuario.email },
            process.env.JWT_SECRET || 'segredo-padrao',
            { expiresIn: '7d' }
        );

        res.json({
            mensagem: 'Login realizado com sucesso!',
            token,
            usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email }
        });
    } catch (erro) {
        console.error('Erro no login:', erro);
        res.status(500).json({ erro: 'Erro no servidor' });
    }
});

router.get('/perfil', verificarToken, async (req, res) => {
    try {
        const { rows: usuarios } = await db.query(
            'SELECT id, nome, email FROM usuarios WHERE id = $1', [req.usuario.id]
        );

        if (usuarios.length === 0) {
            return res.status(404).json({ erro: 'Usuário não encontrado' });
        }

        res.json(usuarios[0]);
    } catch (erro) {
        console.error('Erro ao buscar perfil:', erro);
        res.status(500).json({ erro: 'Erro no servidor' });
    }
});

router.get('/meus-itens', verificarToken, async (req, res) => {
    try {
        const { rows } = await db.query(
            'SELECT id, descricao, postador, imagemPath, dataCriacao FROM doacoes WHERE postadorId = $1 ORDER BY dataCriacao DESC',
            [req.usuario.id]
        );

        const doacoes = rows.map(row => ({
            id: row.id,
            descricao: row.descricao,
            postador: row.postador,
            imagemPath: row.imagemPath,
            data: new Date(row.dataCriacao).toLocaleDateString('pt-BR')
        }));

        res.json(doacoes);
    } catch (erro) {
        console.error('Erro ao buscar meus itens:', erro);
        res.status(500).json({ erro: erro.message });
    }
});


router.delete('/meus-itens/:id', verificarToken, async (req, res) => {
    const id = req.params.id;

    try {
        const { rows: doacoes } = await db.query(
            'SELECT * FROM doacoes WHERE id = $1 AND postadorId = $2', [id, req.usuario.id]
        );

        if (doacoes.length === 0) {
            return res.status(404).json({ erro: 'Item não encontrado ou você não é o dono' });
        }

        const doacao = doacoes[0];

        if (doacao.imagemPath) {
            const path = require('path');
            const fs = require('fs');
            const uploadDir = process.env.UPLOADS_DIR || path.join(__dirname, 'uploads');
            const caminhoImagem = path.join(uploadDir, doacao.imagemPath);
            fs.unlink(caminhoImagem, (err) => {
                if (err) console.error('Erro ao remover imagem:', err.message);
            });
        }

        await db.query('DELETE FROM doacoes WHERE id = $1', [id]);

        res.json({ mensagem: 'Item removido com sucesso' });
    } catch (erro) {
        console.error('Erro ao deletar item:', erro);
        res.status(500).json({ erro: erro.message });
    }
});

function verificarToken(req, res, next) {
    const token = req.headers['authorization']?.split(' ')[1];

    if (!token) {
        return res.status(401).json({ erro: 'Token de autenticação necessário' });
    }

    try {
        const usuarioDecodificado = jwt.verify(token, process.env.JWT_SECRET || 'segredo-padrao');
        req.usuario = usuarioDecodificado;
        next();
    } catch (erro) {
        return res.status(403).json({ erro: 'Token inválido ou expirado' });
    }
}

module.exports = router;