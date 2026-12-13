module.exports.datastores = {
  default: {
    adapter: 'sails-mysql',
    url: `mysql://${process.env.DB_USER}:${encodeURIComponent(process.env.DB_PASSWORD)}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`,
    ssl: {
      ca: require('fs').readFileSync(process.env.DB_SSL_CA, 'utf8')
    }
  }
};
