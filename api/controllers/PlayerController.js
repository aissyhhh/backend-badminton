module.exports = {
  find: async function (req, res) {
    try {
      const pesertaList = await PesertaPendaftaran.find()
        .populate('player_id')
        .populate('kelas_turnamen_id')
        .sort('urutan_pemain ASC');

      const players = pesertaList
        .filter((peserta) => peserta.player_id)
        .map((peserta) => {
          const player = peserta.player_id;
          const kelas = peserta.kelas_turnamen_id;

          return {
            id: player.id,
            nama: player.nama,
            nik: player.nik || peserta.nik || "",
            gambar_diri:
              player.gambar_diri ||
              peserta.foto_peserta ||
              null,
            sektor:
              kelas?.sektor ||
              player.sektor ||
              "-",
            rank: player.rank ?? 0,
            point: player.point ?? 0,
            pendaftaran_id: peserta.pendaftaran_id,
            urutan_pemain: peserta.urutan_pemain,
          };
        });

      players.sort((a, b) => a.rank - b.rank);

      return res.json({
        success: true,
        data: players,
      });
    } catch (error) {
      sails.log.error('Gagal mengambil data pemain:', error);

      return res.serverError({
        success: false,
        message: 'Gagal mengambil data pemain',
      });
    }
  },
};