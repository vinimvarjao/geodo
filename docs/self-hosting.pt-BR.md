# Auto-hospedagem

O Geodo foi feito para rodar no seu próprio servidor. O `infra/docker-compose.yml` sobe tudo: PostgreSQL (pgvector), a API, o app web e o site estático. Seus livros ficam no volume `geodo_files` e o banco em `geodo_db`.

## Começo rápido

```sh
git clone https://github.com/vinimvarjao/geodo.git
cd geodo
cp infra/.env.example infra/.env     # defina POSTGRES_PASSWORD, PUBLIC_URL, CORS_ORIGIN, VITE_API_URL
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
```

A API aplica as migrações do banco ao iniciar e `/health` informa o estado do banco. Coloque um proxy reverso com HTTPS na frente da API e do app web (a API escuta na porta 3000; o app web e o site, na 80).

## Variáveis de ambiente

| Variável | Para que serve |
| --- | --- |
| `POSTGRES_PASSWORD` | Senha do banco. Obrigatória: o compose não sobe sem ela. |
| `PUBLIC_URL` | Endereço público da API, por exemplo `https://api.exemplo.com`. Usado como emissor OAuth do [conector](mcp.pt-BR.md). |
| `CORS_ORIGIN` | Lista, separada por vírgulas, de origens autorizadas a chamar a API: o endereço do app web mais `https://localhost,capacitor://localhost` para o app Android. |
| `VITE_API_URL` | Endereço da API embutido no app web na hora do build. Refaça o build do serviço `app` se mudar. |
| `NEWS_WORKERS` | Use `off` para desligar os workers de coleta e ranking de notícias (útil em servidores com pouca CPU). |
| `NEWS_FETCH_MINUTES` | De quantos em quantos minutos os feeds são buscados (padrão 60). |

`POSTGRES_USER`, `POSTGRES_DB` e `MAX_FILE_BYTES` (maior arquivo de livro, padrão 300 MB) são opcionais.

## Coolify

1. Crie um recurso a partir do repositório no GitHub com o build pack **Docker Compose**.
2. Defina **Base directory** como `/infra` e **Docker Compose location** como `/docker-compose.yml`.
3. Adicione as variáveis de ambiente acima.
4. Atribua domínios: `site` e `app` na porta 80, e `api` com a porta explícita, por exemplo `https://api.exemplo.com:3000`. Sem o `:3000` o proxy manda o tráfego para a porta errada.
5. Faça o deploy. Aponte o app Android e o app web para a sua API em **Perfil -> Conta e sincronização**.

## Backups

Faça backup dos volumes `geodo_db` (banco) e `geodo_files` (arquivos dos livros). O resto se reconstrói a partir do repositório.
