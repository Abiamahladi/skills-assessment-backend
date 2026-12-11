const db = require('../../config/database');

const publicFields = [
  'id',
  'full_name',
  'email',
  'role',
  'is_active',
  'created_at',
  'updated_at',
  'last_login_at',
];

async function createUser(data) {
  const [user] = await db('users').insert(data).returning(publicFields);

  return user;
}

async function findByEmail(email) {
  return db('users').where({ email }).first();
}

async function findById(id) {
  return db('users').select(publicFields).where({ id }).first();
}

async function updateLastLogin(id) {
  return db('users').where({ id, is_active: true }).update({
    last_login_at: db.fn.now(),
    updated_at: db.fn.now(),
  });
}

module.exports = {
  createUser,
  findByEmail,
  findById,
  updateLastLogin,
};
