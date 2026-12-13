module.exports = {
  find: async function (req, res) {
    try {
      const pesertaList = await PesertaPendaftaran.find()
        .populate('player_id')
        .populate('pendaftaran_id')
        .populate('kelas_turnamen_id')
        .sort('urutan_pemain ASC');

      const players = await Promise.all(
        pesertaList
          .filter((peserta) => peserta.player_id)
          .map(async (peserta) => {
            const player = peserta.player_id;
            const kelas = peserta.kelas_turnamen_id;
            const pendaftaran = peserta.pendaftaran_id;

            let turnamen = null;

            if (pendaftaran?.turnamen_id) {
              turnamen = await Turnamen.findOne({
                id: pendaftaran.turnamen_id,
              });
            }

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
              pendaftaran_id: pendaftaran?.id ?? null,
              urutan_pemain: peserta.urutan_pemain,

              riwayat_turnamen: pendaftaran
                ? {
                  pendaftaran_id: pendaftaran.id,
                  nama_turnamen: turnamen?.nama || "-",
                  tanggal_mulai: turnamen?.tanggal_mulai || null,
                  tanggal_berakhir: turnamen?.tanggal_berakhir || null,
                  tanggal_daftar: pendaftaran.tanggal_daftar || null,
                  status_pendaftaran:
                    pendaftaran.status_pendaftaran || "-",
                  sektor: kelas?.sektor || "-",
                }
                : null,
            };
          })
      );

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