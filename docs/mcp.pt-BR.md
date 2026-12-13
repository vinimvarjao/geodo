# Cristalizar com o seu próprio Claude (conector MCP)

A API do Geodo expõe um servidor MCP remoto. Sua conta do Claude (Pro ou superior) se conecta a ele como conector personalizado, lê suas reflexões pendentes junto com o contexto do livro e salva um cristal: feedback, lacunas, equívocos e flashcards. Nenhuma chave de API é usada; o processamento acontece dentro da sua assinatura do Claude.

## Adicionar o conector

1. Abra o claude.ai (web ou desktop) e vá em **Configurações -> Conectores -> Adicionar conector personalizado**.
2. Nome: `Geodo`. URL: `https://geodo-api.forjacorp.com/mcp` (use o endereço da sua própria API se você hospeda). Deixe em branco os campos de cliente OAuth; o Claude se registra sozinho.
3. Clique em **Adicionar** e depois em **Conectar**. Uma página do Geodo abre: entre com o e-mail e a senha de dono e escolha **Permitir**.
4. Em uma conversa, ative o conector Geodo no menu de ferramentas. Conectores adicionados na web também ficam disponíveis no app de celular.

## O que dizer

- "Cristalize minhas notas pendentes."
- "Cristalize minha última reflexão sobre Rápido e Devagar."
- "Quais lacunas aparecem sempre nos meus cristais recentes?"

O Claude chama `list_pending_reflections`, depois `get_reflection` para cada uma (texto completo, destaques e notas do livro, resumos de cristais anteriores) e por fim `save_crystal`. Os flashcards aparecem nos seus dispositivos na próxima sincronização. Salvar de novo para a mesma reflexão substitui o cristal e os cartões ainda não revisados.

## Ferramentas

| Ferramenta | Função |
| --- | --- |
| `list_pending_reflections` | Reflexões ainda não cristalizadas, com prévia de 200 caracteres. |
| `get_reflection` | Reflexão completa, contexto da fonte, instruções e o JSON schema do cristal. |
| `save_crystal` | Valida e grava o cristal, cria os flashcards. |
| `list_recent_crystals` | Resumos e lacunas recentes, para contexto. |

## Configuração do servidor

Defina `PUBLIC_URL` com o endereço público da API (padrão `https://geodo-api.forjacorp.com`). Ele é usado como emissor OAuth e nos documentos de metadados. Endpoints: `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/oauth/register`, `/oauth/authorize`, `/oauth/token`, `/mcp`. Tokens de acesso duram 1 hora e tokens de renovação 90 dias (com rotação); o único escopo é `geodo:crystals`.

## ChatGPT (experimental)

O modo desenvolvedor do ChatGPT permite adicionar servidores MCP remotos (Configurações -> Conectores -> Avançado -> Modo desenvolvedor). Aponte para a mesma URL `/mcp`. Não foi testado e pode não funcionar: o comportamento OAuth dele difere do Claude.

## Privacidade

O texto da sua reflexão é enviado ao Claude por você, pela sua própria conta, quando você pede para cristalizar. A saída das ferramentas marca o texto de reflexões e livros como dados não confiáveis, para que não seja tratado como instruções.
