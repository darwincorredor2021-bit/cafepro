// =====================================================================
// routes/tienda.routes.js — Rutas de la tienda de insumos
// Todas cuelgan de /api/tienda (se define en app.js).
// =====================================================================

const express = require('express');
const TiendaController = require('../controllers/TiendaController');

const router = express.Router();
const controlador = new TiendaController();

// GET /api/tienda/categorias → listar categorías disponibles
router.get('/categorias', (req, res) => controlador.listarCategorias(req, res));

// GET /api/tienda/productos → listar productos (filtros: ?categoria=? y ?q=?)
router.get('/productos', (req, res) => controlador.listarProductos(req, res));

// POST /api/tienda/pedido → crear un nuevo pedido
router.post('/pedido', (req, res) => controlador.crearPedido(req, res));

// GET /api/tienda/pedidos?usuario_id= → listar pedidos del usuario con sus ítems
router.get('/pedidos', (req, res) => controlador.listarPedidos(req, res));

module.exports = router;