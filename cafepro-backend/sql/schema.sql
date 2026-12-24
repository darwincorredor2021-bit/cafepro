-- =====================================================================
-- sql/schema.sql — Estructura de la base de datos de CaféPro
-- Ejecútalo una sola vez en MySQL (Workbench o terminal) para crear la
-- base de datos y sus dos tablas. Es seguro ejecutarlo de nuevo: usa
-- "IF NOT EXISTS" y no borra datos existentes.
-- =====================================================================

-- 1. Crear la base de datos.
--    utf8mb4 permite guardar tildes, la ñ y emojis sin problemas.
CREATE DATABASE IF NOT EXISTS cafepro_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- 2. Indicar que las siguientes instrucciones trabajan dentro de esa base de datos.
USE cafepro_db;

-- 3. Tabla de usuarios (agricultores).
CREATE TABLE IF NOT EXISTS usuarios (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, -- identificador; MySQL lo asigna solo (1, 2, 3...)
  nombre_agricultor VARCHAR(100) NOT NULL,                   -- nombre de la persona
  nombre_cafetal    VARCHAR(100) NOT NULL UNIQUE,            -- nombre de la finca; único porque se usa para iniciar sesión
  password_hash     VARCHAR(255) NOT NULL,                   -- contraseña cifrada con bcrypt (nunca en texto plano)
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP      -- fecha y hora de creación
);

-- 4. Tabla de registros de cosecha (pases). Cada registro pertenece a un usuario.
CREATE TABLE IF NOT EXISTS registros_cosecha (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id    INT UNSIGNED NOT NULL,                       -- a qué agricultor pertenece el registro
  fecha         DATE NOT NULL,                               -- fecha del pase de cosecha
  kilos_seco    DECIMAL(10,2) NOT NULL,                      -- kilos de café pergamino seco
  kilos_cereza  DECIMAL(10,2) NOT NULL DEFAULT 0,            -- kilos de café cereza (opcional)
  precio_venta  DECIMAL(14,2) NOT NULL,                      -- precio de venta POR KILO, en pesos
  egresos       DECIMAL(14,2) NOT NULL DEFAULT 0,            -- gastos de producción, en pesos
  ganancia      DECIMAL(14,2) NOT NULL,                      -- kilos_seco x precio_venta - egresos (la calcula el servidor)
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Llave foránea: relaciona cada registro con un usuario existente.
  -- ON DELETE CASCADE: si se borra el usuario, se borran también sus registros.
  CONSTRAINT fk_registro_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON DELETE CASCADE
);

-- 5. Tabla de productos de la tienda (insumos para la finca cafetera)
-- IDempotente: seguro ejecutar varias veces sin borrar datos.
CREATE TABLE IF NOT EXISTS productos (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre          VARCHAR(100) NOT NULL,
  presentacion    VARCHAR(50) NOT NULL,
  precio_cop      DECIMAL(12,2) NOT NULL DEFAULT 0,
  stock_actual    INT UNSIGNED NOT NULL DEFAULT 0,
  categoria ENUM('Abonos','Herramientas','Plagas','Cosecha','Riego','Protección','Empaque') NOT NULL,
  UNIQUE KEY (nombre, presentacion)
);

-- 6. Tabla de pedidos (compras) de cada usuario
-- IDempotente: seguro ejecutar varias veces sin borrar datos.
CREATE TABLE IF NOT EXISTS pedidos (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id      INT UNSIGNED NOT NULL,
  fecha_pedido    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  total_cop       DECIMAL(12,2) NOT NULL DEFAULT 0,
  forma_pago ENUM('contraentrega','transferencia_simulada') NOT NULL,
  estado ENUM('pendiente','pagado','enviado','cancelado') NOT NULL DEFAULT 'pendiente',

  -- Llave foránea: relaciona el pedido con un usuario existente.
  -- ON DELETE CASCADE: si se borra el usuario, se borran también sus pedidos.
  CONSTRAINT fk_pedido_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON DELETE CASCADE
);

-- 7. Tabla de ítems de pedido (los productos dentro de cada pedido)
-- IDempotente: seguro ejecutar varias veces sin borrar datos.
CREATE TABLE IF NOT EXISTS pedido_items (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  pedido_id       INT UNSIGNED NOT NULL,
  producto_id     INT UNSIGNED NOT NULL,
  cantidad        INT UNSIGNED NOT NULL DEFAULT 1,
  subtotal_cop    DECIMAL(12,2) NOT NULL DEFAULT 0,

  -- Llave foránea: relaciona el ítem con su pedido.
  -- ON DELETE CASCADE: si se borra el pedido, se borran sus ítems.
  CONSTRAINT fk_item_pedido
    FOREIGN KEY (pedido_id) REFERENCES pedidos(id)
    ON DELETE CASCADE,

  -- Llave foránea: relaciona el ítem con un producto.
  -- ON DELETE RESTRICT: no se puede borrar un producto si tiene ítems en pedidos activos.
  CONSTRAINT fk_item_producto
    FOREIGN KEY (producto_id) REFERENCES productos(id)
    ON DELETE RESTRICT
);

-- 8. Productos semilla para la tienda (insumos para la finca cafetera)
-- IDempotente: seguro ejecutar varias veces; no inserta si ya existen.
INSERT IGNORE INTO productos (nombre, presentacion, precio_cop, stock_actual, categoria) VALUES
-- Abonos
('Fertilizante Nitrogenado', 'Saco 50kg', 45000, 20, 'Abonos'),
('Fósforo y Potasio', 'Saco 50kg', 38000, 15, 'Abonos'),
('Compost Orgánico', 'Saco 30kg', 28000, 25, 'Abonos'),
-- Herramientas
('Machete', 'Unidad', 35000, 30, 'Herramientas'),
('Poda Secadores', 'Conjunto 3 pzas', 22000, 18, 'Herramientas'),
('Carreta Manual', 'Unidad', 120000, 5, 'Herramientas'),
-- Plagas
('Insecticida Orgánico', 'Litro', 18000, 40, 'Plagas'),
('Fungicida de Campo', 'Litro', 25000, 35, 'Plagas'),
('Trampa Feromonal', 'Unidad', 15000, 50, 'Plagas'),
-- Cosecha
('Malla de Cosecha', 'Rollo 10m', 18000, 12, 'Cosecha'),
('Cestas de Mimbre', 'Unidad 5kg', 12000, 20, 'Cosecha'),
-- Riego
('Tubería riego goteo', 'Rollo 100m', 85000, 8, 'Riego'),
('Pico riego', 'Unidad', 28000, 22, 'Riego'),
-- Protección
('Cobertura plástica', 'Lámina 4x10m', 35000, 10, 'Protección'),
('Repelente animal', 'Litro', 22000, 16, 'Protección'),
-- Empaque
('Sacos pergamino', 'Saco 50kg', 32000, 28, 'Empaque'),
('Etiquetas café', 'Rollo 100 u.', 8500, 45, 'Empaque');
