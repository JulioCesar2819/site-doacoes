const API_URL = window.location.origin + '/api';
var token = localStorage.getItem('token');

document.addEventListener('DOMContentLoaded', function() {
    
    if (token) {
        atualizarInterfaceLogado();
    }
    
    carregarDoacoes();
    
    document.getElementById('loginForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        var email = document.getElementById('loginEmail').value;
        var senha = document.getElementById('loginSenha').value;
        
        try {
            var resposta = await fetch(API_URL + '/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email, senha: senha })
            });
            
            var dados = await resposta.json();
            
            if (!resposta.ok) {
                alert(dados.erro || 'Erro no login');
                return;
            }
            
            token = dados.token;
            localStorage.setItem('token', token);
            fecharModal();
            atualizarInterfaceLogado();
            carregarDoacoes();
            
        } catch (erro) {
            console.error('Erro no login:', erro);
            alert('Erro ao conectar com o servidor');
        }
    });
    
    document.getElementById('cadastroForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        var nome = document.getElementById('cadastroNome').value;
        var email = document.getElementById('cadastroEmail').value;
        var senha = document.getElementById('cadastroSenha').value;
        
        try {
            var resposta = await fetch(API_URL + '/auth/cadastro', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nome: nome, email: email, senha: senha })
            });
            
            var dados = await resposta.json();
            
            if (!resposta.ok) {
                alert(dados.erro || 'Erro no cadastro');
                return;
            }
            
            token = dados.token;
            localStorage.setItem('token', token);
            fecharModal();
            atualizarInterfaceLogado();
            
        } catch (erro) {
            console.error('Erro no cadastro:', erro);
            alert('Erro ao conectar com o servidor');
        }
    });
    
    document.getElementById('FormsDoacao').addEventListener('submit', async function(e) {
        e.preventDefault();
        
        if (!token) {
            alert('Você precisa estar logado para doar.');
            mostrarModal('login');
            return;
        }
        
        var descricao = document.getElementById('descricao').value;
        var imagemInput = document.getElementById('imagem');
        
        var formData = new FormData();
        formData.append('descricao', descricao);
        
        if (imagemInput.files[0]) {
            formData.append('imagem', imagemInput.files[0]);
        }
        
        try {
            var resposta = await fetch(API_URL + '/doacoes', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer ' + token },
                body: formData
            });
            
            if (!resposta.ok) {
                var erroMsg = 'Erro desconhecido';
                try {
                    var erro = await resposta.json();
                    erroMsg = erro.erro || 'Erro desconhecido';
                } catch(e) {
                    erroMsg = 'Erro do servidor (status ' + resposta.status + ')';
                }
                alert('Erro ao postar: ' + erroMsg);
                return;
            }
            
            alert('Doação publicada com sucesso!');
            document.getElementById('FormsDoacao').reset();
            carregarDoacoes();
            
        } catch (erro) {
            console.error('Erro:', erro);
            alert('Erro ao conectar com o servidor');
        }
    });
});

function atualizarInterfaceLogado() {
    document.getElementById('btnLogin').style.display = 'none';
    document.getElementById('btnCadastro').style.display = 'none';
    document.getElementById('userInfo').style.display = 'flex';
    document.getElementById('formulario').style.display = 'block';
    
    fetch(API_URL + '/auth/perfil', {
        headers: { 'Authorization': 'Bearer ' + token }
    })
    .then(function(res) { return res.json(); })
    .then(function(dados) {
        document.getElementById('nomeUsuario').textContent = dados.nome;
    })
    .catch(function(erro) {
        console.error('Erro ao pegar perfil:', erro);
        logout();
    });
}

function logout() {
    token = null;
    localStorage.removeItem('token');
    document.getElementById('btnLogin').style.display = 'inline-block';
    document.getElementById('btnCadastro').style.display = 'inline-block';
    document.getElementById('userInfo').style.display = 'none';
    document.getElementById('formulario').style.display = 'none';
    alert('Você saiu da conta.');
}

function mostrarModal(tipo) {
    document.getElementById('modalAuth').style.display = 'block';
    document.getElementById('formLogin').style.display = (tipo === 'login') ? 'block' : 'none';
    document.getElementById('formCadastro').style.display = (tipo === 'cadastro') ? 'block' : 'none';
}

function fecharModal() {
    document.getElementById('modalAuth').style.display = 'none';
}

window.onclick = function(event) {
    var modal = document.getElementById('modalAuth');
    if (event.target === modal) {
        fecharModal();
    }
}

async function carregarDoacoes() {
    try {
        var resposta = await fetch(API_URL + '/doacoes');
        var doacoes = await resposta.json();
        exibirDoacoes(doacoes);
    } catch (erro) {
        console.error('Erro ao carregar doações:', erro);
    }
}

function exibirDoacoes(doacoes) {
    var lista = document.getElementById('listaDoacoes');
    lista.innerHTML = '';
    
    if (!doacoes || doacoes.length === 0) {
        lista.innerHTML = '<p style="text-align: center; color: #686868;">Nenhuma doação postada ainda.</p>';
        return;
    }
    
    for (var i = 0; i < doacoes.length; i++) {
        var doacao = doacoes[i];
        var card = document.createElement('div');
        card.className = 'doacao-card';
        
        var imagemHtml = '';
        if (doacao.imagemPath) {
            var caminho = window.location.origin + '/uploads/' + doacao.imagemPath;
           imagemHtml = `<img src="${API_URL}/uploads/${doacao.imagemPath}" alt="Imagem do item">`;
        } else {
            imagemHtml = '<div style="width: 200px; height: 200px; background: #ddd; border-radius: 4px; display: flex; align-items: center; justify-content: center; color: #666;">Sem imagem</div>';
        }
        
        var dataFormatada = doacao.data || 'Data desconhecida';
        
        card.innerHTML = 
            imagemHtml +
            '<div class="doacao-info">' +
                '<h3>' + doacao.postador + '</h3>' +
                '<p>' + doacao.descricao + '</p>' +
                '<small>Postado em: ' + dataFormatada + '</small>' +
            '</div>';
        
        lista.appendChild(card);
    }
}