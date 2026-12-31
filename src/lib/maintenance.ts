/**
 * MODO MANUTENÇÃO
 *
 * true  → todo o site público responde com a página /manutencao (HTTP 503).
 *         O painel /admin e os redirects /pedido e /pedidos continuam funcionando.
 * false → site normal.
 *
 * Para ligar/desligar: troque o valor abaixo e faça o deploy.
 */
export const MAINTENANCE_ON = false;
