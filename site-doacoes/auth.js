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
        db.get('SELECT * FROM usuarios WHERE email = ?', [email], async (err, usuarioExistente) => {
            if (err) {
                return res.status(500).json({ erro: err.message });
            }
            if (usuarioExistente) {
                return res.status(409).json({ erro: 'Este email já está cadastrado' });
            }

            const salt = await bcrypt.genSalt(10);
            const senhaCriptografada = await bcrypt.hash(senha, salt);

            db.run(
                'INSERT INTO usuarios (nome, email, senha) VALUES (?, ?, ?)',
                [nome, email, senhaCriptografada],
                function (err) {
                    if (err) {
                        return res.status(500).json({ erro: err.message });
                    }

                    const token = jwt.sign(
                        { id: this.lastID, email, nome },
                        process.env.JWT_SECRET || 'segredo-padrao-mudou-no-deploy',
                        { expiresIn: '7d' }
                    );

                    res.status(201).json({
                        mensagem: 'Usuário cadastrado com sucesso!',
                        token,
                        usuario: { id: this.lastID, nome, email }
                    });
                }
            );
        });
    } catch (erro) {
        res.status(500).json({ erro: 'Erro no servidor' });
    }
});

router.post('/login', loginLimiter, (req, res) => {
    const { email, senha } = req.body;

    if (!email || !senha) {
        return res.status(400).json({ erro: 'Email e senha são obrigatórios' });
    }

    db.get('SELECT * FROM usuarios WHERE email = ?', [email], async (err, usuario) => {
        if (err) {
            return res.status(500).json({ erro: err.message });
        }
        if (!usuario) {
            return res.status(401).json({ erro: 'Email ou senha incorretos' });
        }

        const senhasIguais = await bcrypt.compare(senha, usuario.senha);
        if (!senhasIguais) {
            return res.status(401).json({ erro: 'Email ou senha incorretos' });
        }

        const token = jwt.sign(
            { id: usuario.id, email: usuario.email, nome: usuario.nome },
            process.env.JWT_SECRET || 'segredo-padrao-mudou-no-deploy',
            { expiresIn: '7d' }
        );

        res.json({
            mensagem: 'Login realizado com sucesso!',
            token,
            usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email }
        });
    });
});

router.get('/perfil', verificarToken, (req, res) => {
    res.json({
        id: req.usuario.id,
        nome: req.usuario.nome,
        email: req.usuario.email
    });
});

router.get('/meus-itens', verificarToken, (req, res) => {
    db.all('SELECT * FROM doacoes WHERE postadorId = ? ORDER BY dataCriacao DESC',
        [req.usuario.id],
        (err, rows) => {
            if (err) {
                return res.status(500).json({ erro: err.message });
            }

            const doacoes = rows.map(row => ({
                id: row.id,
                descricao: row.descricao,
                postador: row.postador,
                imagemPath: row.imagemPath,
                data: new Date(row.dataCriacao).toLocaleDateString('pt-BR')
            }));

            res.json(doacoes);
        }
    );
});

router.delete('/meus-itens/:id', verificarToken, (req, res) => {
    const id = req.params.id;

    db.get('SELECT * FROM doacoes WHERE id = ? AND postadorId = ?', [id, req.usuario.id], (err, doacao) => {
        if (err) {
            return res.status(500).json({ erro: err.message });
        }
        if (!doacao) {
            return res.status(404).json({ erro: 'Item não encontrado ou você não é o dono' });
        }

        // Cloudinary: remover imagem da nuvem
        if (doacao.imagemPath) {
            const publicId = doacao.imagemPath.split('/').pop().split('.')[0];
            cloudinary.uploader.destroy(`doacoes/${publicId}`, (error, result) => {
                if (error) console.error('Erro ao remover imagem do Cloudinary:', error);
            });
        }

        db.run('DELETE FROM doacoes WHERE id = ?', [id], function (err) {
            if (err) {
                return res.status(500).json({ erro: err.message });
            }
            res.json({ mensagem: 'Item removido com sucesso' });
        });
    });
});

function verificarToken(req, res, next) {
    const token = req.headers['authorization']?.split(' ')[1];

    if (!token) {
        return res.status(401).json({ erro: 'Token de autenticação necessário' });
    }

    try {
        const usuarioDecodificado = jwt.verify(token, process.env.JWT_SECRET || 'segredo-padrao-mudou-no-deploy');
        req.usuario = usuarioDecodificado;
        next();
    } catch (erro) {
        return res.status(403).json({ erro: 'Token inválido ou expirado' });
    }
}

module.exports = router;