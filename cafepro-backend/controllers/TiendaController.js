// =====================================================================
// controllers/TiendaController.js — Controlador de la tienda de insumos
// Extiende BaseController: hereda manejarError y la lógica común.
// =====================================================================

const db = require('../config/db');
const BaseController = require('./BaseController');

class TiendaController extends BaseController {

  /**
   * LISTAR CATEGORÍAS
   * Devuelve las categorías únicas de productos disponibles.
   */
  async listarCategorias(req, res) {
    try {
      const filas = await db.query(
        'SELECT DISTINCT categoria FROM productos ORDER BY categoria'
      );
      const categorias = filas.map(f => f.categoria);
      res.json({ categorias });
    } catch (error) {
      this.manejarError(res, error);
    }
  }

  /**
   * LISTAR PRODUCTOS
   * Filtros opcionales: ?categoria=Abonos y ?q=texto para búsqueda en tiempo real.
   */
  async listarProductos(req, res) {
    try {
      const { categoria, q } = req.query;

      let sql = 'SELECT id, nombre, presentacion, precio_cop, stock_actual, categoria FROM productos WHERE 1=1';
      const params = [];

      if (categoria && categoria !== 'Todos') {
        sql += ' AND categoria = ?';
        params.push(categoria);
      }

      if (q) {
        sql += ' AND (nombre LIKE ? OR presentacion LIKE ?)';
        params.push(`%${q}%`, `%${q}%`);
      }

      sql += ' ORDER BY categoria, nombre';

      const filas = await db.query(sql, params);
      res.json({ productos: filas });
    } catch (error) {
      this.manejarError(res, error);
    }
  }

  /**
   * CREAR PEDIDO
   * Valida usuario_id y cantidad > 0, lee precios y stock reales de MySQL,
   * verifica stock suficiente, descuenta stock, calcula subtotal y total en el servidor
   * usando transacción, responde 201 con el pedido y sus ítems.
   */
  async crearPedido(req, res) {
    try {
      const { usuario_id, items } = req.body;

      if (!usuario_id || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ mensaje: 'usuario_id y items son obligatorios' });
      }

      // Verificar que el usuario existe
      const usuarios = await db.query('SELECT id FROM usuarios WHERE id = ?', [usuario_id]);
      if (usuarios.length === 0) {
        return res.status(400).json({ mensaje: 'El usuario indicado no existe' });
      }

      // Iniciar transacción
      const connection = await db.pool.getConnection();
      try {
        await connection.beginTransaction();

        // Calcular total y validar stock
        let total = 0;
        const itemsProcesados = [];

        for (const item of items) {
          const { producto_id, cantidad } = item;

          if (!producto_id || !cantidad || cantidad <= 0) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({ mensaje: `Cantidad inválida para un producto` });
          }

          // Buscar producto y verificar stock
          const productos = await db.query(
            'SELECT id, nombre, presentacion, precio_cop, stock_actual FROM productos WHERE id = ? FOR UPDATE',
            [producto_id]
          );

          if (productos.length === 0) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({ mensaje: `Producto con id ${producto_id} no encontrado` });
          }

          const producto = productos[0];
          if (producto.stock_actual < cantidad) {
            await connection.rollback();
            connection.release();
            return res.status(400).json({ mensaje: `Stock insuficiente para ${producto.nombre}. Disponible: ${producto.stock_actual}` });
          }

          const subtotal = producto.precio_cop * cantidad;
          total += subtotal;

          // Descontar stock
          await db.query(
            'UPDATE productos SET stock_actual = stock_actual - ? WHERE id = ?',
            [cantidad, producto_id]
          );

          itemsProcesados.push({
            producto_id,
            cantidad,
            subtotal_cop: subtotal
          });
        }

        // Crear el pedido
        const resultado = await db.query(
          'INSERT INTO pedidos (usuario_id, total_cop, forma_pago) VALUES (?, ?, ?)',
          [usuario_id, total, req.body.forma_pago || 'contraentrega']
        );
        const pedidoId = resultado.insertId;

        // Crear los ítems del pedido
        for (const item of itemsProcesados) {
          await db.query(
            'INSERT INTO pedido_items (pedido_id, producto_id, cantidad, subtotal_cop) VALUES (?, ?, ?, ?)',
            [pedidoId, item.producto_id, item.cantidad, item.subtotal_cop]
          );
        }

        // Obtener el pedido completo con ítems
        const [pedido] = await db.query(
          `SELECT p.id, p.usuario_id, p.fecha_pedido, p.total_cop, p.forma_pago, p.estado,
            JSON_ARRAYAGG(
              JSON_OBJECT(
                'item_id', pi.id,
                'producto_id', pi.producto_id,
                'cantidad', pi.cantidad,
                'subtotal_cop', pi.subtotal_cop
              )
            ) AS items
          FROM pedidos p
          LEFT JOIN pedido_items pi ON p.id = pi.pedido_id
          WHERE p.id = ?
          GROUP BY p.id`,
          [pedidoId]
        );

        await connection.commit();
        connection.release();

        res.status(201).json({
          mensaje: 'Pedido creado correctamente',
          pedido: pedido[0]
        });
      } catch (error) {
        await connection.rollback();
        connection.release();
        throw error;
      }
    } catch (error) {
      this.manejarError(res, error);
    }
  }

  /**
   * LISTAR PEDIDOS
   * Por usuario_id, con sus ítems.
   */
  async listarPedidos(req, res) {
    try {
      const { usuario_id } = req.query;

      if (!usuario_id) {
        return res.status(400).json({ mensaje: 'usuario_id es obligatorio' });
      }

      const pedidos = await db.query(
        `SELECT p.id, p.usuario_id, p.fecha_pedido, p.total_cop, p.forma_pago, p.estado,
          JSON_ARRAYAGG(
            JSON_OBJECT(
              'item_id', pi.id,
              'producto_id', pi.producto_id,
              'cantidad', pi.cantidad,
              'subtotal_cop', pi.subtotal_cop
            )
          ) AS items
        FROM pedidos p
        LEFT JOIN pedido_items pi ON p.id = pi.pedido_id
        WHERE p.usuario_id = ?
        GROUP BY p.id
        ORDER BY p.fecha_pedido DESC`,
        [usuario_id]
      );

      res.json({ pedidos });
    } catch (error) {
      this.manejarError(res, error);
    }
  }
}

module.exports = TiendaController;