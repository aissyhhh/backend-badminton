const KelasTurnamenController = require("../api/controllers/KelasTurnamenController");
const KelasTurnamen = require("../api/models/KelasTurnamen");

module.exports.policies = {
  '*': 'isAuthenticated',

  AuthController: {
    login: true,
    me: 'isAuthenticated',
  },

  UserController: {
    '*': ['isAuthenticated', 'isAdmin'],
  },

  WasitController: {
    '*': ['isAuthenticated', 'isWasit'],
  },

  PertandinganController: {
    '*': ['isAuthenticated', 'isAdmin'],
    getLiveScore: ['isAuthenticated', 'isWasit'],
    updateLiveScore: ['isAuthenticated', 'isWasit'],
  },

  LapanganController: {
    '*': ['isAuthenticated', 'isAdmin'],
  },

  PlayerController: {
    find: true,
    '*': ['isAuthenticated', 'isAdmin'],
  },

  ArticleController: {
    list: true,
    detail: true,
    findBySlug: true,
    serveGambar: true,
    '*': ['isAuthenticated', 'isAdmin'],
  },

  TurnamenController: {
    find: true,
    findOne: true,
    serveGambar: true,
    '*': ['isAuthenticated', 'isAdmin'],
  },

  KelasTurnamenController: {
    '*': ['isAuthenticated', 'isAdmin'],
    find: true,
    findOne: true,
    findByTurnamen: true,
  },

  PendaftaranController: {
    create: true,
    findByKode: true,
    findPlayersByTurnamen: true,
    serveFotoPeserta: true,
    uploadDokumen: true,
    find: ['isAuthenticated', 'isAdmin'],
    findOne: ['isAuthenticated', 'isAdmin'],
    updateStatus: ['isAuthenticated', 'isAdmin'],
    destroy: ['isAuthenticated', 'isAdmin'],
  },

  PembayaranController: {
    create: true,
    uploadBukti: true,
    '*': ['isAuthenticated', 'isAdmin'],
  },
};
