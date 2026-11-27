function getRoundTitle(total) {
    const titles = {
        2: 'Final',
        4: 'Semifinal',
        8: 'Quarter Final',
        16: 'Round of 16',
        32: 'Round of 32',
        64: 'Round of 64',
    };

    return titles[total] || `Round of ${total}`;
}

module.exports = {
    findByKelas: async function (req, res) {
        try {
            const kelasId = req.param('kelasId');

            const draw = await Draw.findOne({
                kelas_turnamen_id: kelasId,
            });

            if (!draw) {
                return res.status(404).json({
                    message: 'Draw belum tersedia',
                });
            }

            return res.json({
                message: 'Draw berhasil diambil',
                data: draw,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal mengambil data draw',
            });
        }
    },

    save: async function (req, res) {
        try {
            const { kelas_turnamen_id, peserta } = req.body;

            if (!kelas_turnamen_id || !Array.isArray(peserta) || peserta.length < 2) {
                return res.badRequest({
                    message: 'Kelas turnamen dan minimal 2 peserta wajib diisi',
                });
            }

            const kelas = await KelasTurnamen.findOne({
                id: kelas_turnamen_id,
            });

            if (!kelas) {
                return res.notFound({
                    message: 'Kelas turnamen tidak ditemukan',
                });
            }

            const drawLama = await Draw.findOne({
                kelas_turnamen_id,
            });

            if (drawLama) {
                if (drawLama.status === 'published') {
                    return res.badRequest({
                        message: 'Draw sudah dipublikasikan dan tidak dapat diacak ulang',
                    });
                }

                const draw = await Draw.updateOne({
                    id: drawLama.id,
                }).set({
                    peserta,
                    status: 'draft',
                });

                return res.json({
                    message: 'Draw berhasil diperbarui',
                    data: draw,
                });
            }

            const draw = await Draw.create({
                kelas_turnamen_id,
                peserta,
                status: 'draft',
            }).fetch();

            return res.status(201).json({
                message: 'Draw berhasil disimpan',
                data: draw,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal menyimpan draw',
                error: error.message,
            });
        }
    },

    updateStatus: async function (req, res) {
        const pertandinganDibuat = [];

        try {
            const id = req.param('id');
            const { status } = req.body;

            if (!['draft', 'published'].includes(status)) {
                return res.badRequest({
                    message: 'Status draw tidak valid',
                });
            }

            const drawLama = await Draw.findOne({ id });

            if (!drawLama) {
                return res.notFound({
                    message: 'Draw tidak ditemukan',
                });
            }

            if (drawLama.status === 'published') {
                return res.badRequest({
                    message: 'Draw sudah dipublikasikan dan tidak dapat diubah',
                });
            }

            if (status === 'draft') {
                const draw = await Draw.updateOne({ id }).set({
                    status: 'draft',
                });

                return res.json({
                    message: 'Draw berhasil diperbarui',
                    data: draw,
                });
            }

            const peserta = drawLama.peserta;

            if (!Array.isArray(peserta) || peserta.length < 2) {
                return res.badRequest({
                    message: 'Minimal harus ada 2 peserta',
                });
            }

            if (!peserta.every(item => item.pendaftaran_id)) {
                return res.badRequest({
                    message: 'Data pendaftaran peserta tidak valid',
                });
            }

            const kelasId = drawLama.kelas_turnamen_id;

            const pertandinganLama = await Pertandingan.find({
                kelas_turnamen_id: kelasId,
            });

            if (pertandinganLama.length > 0) {
                return res.badRequest({
                    message: 'Pertandingan untuk kelas ini sudah tersedia',
                });
            }

            const totalPeserta = peserta.length;

            let bracketSize = 2;

            while (bracketSize < totalPeserta) {
                bracketSize *= 2;
            }

            const byeCount = bracketSize - totalPeserta;
            const totalFirstMatches = bracketSize / 2;

            let pesertaIndex = 0;

            // Membuat slot pertandingan babak pertama
            let sumberBabak = [];

            for (let i = 0; i < totalFirstMatches; i++) {
                if (i < byeCount) {
                    sumberBabak.push({
                        type: 'bye',
                        pendaftaran_id: peserta[pesertaIndex++].pendaftaran_id,
                    });
                } else {
                    const peserta1 = peserta[pesertaIndex++];
                    const peserta2 = peserta[pesertaIndex++];

                    const pertandingan = await Pertandingan.create({
                        kelas_turnamen_id: kelasId,
                        peserta1_pendaftaran_id: peserta1.pendaftaran_id,
                        peserta2_pendaftaran_id: peserta2.pendaftaran_id,
                        babak: getRoundTitle(bracketSize),
                        nomor_pertandingan: i + 1,
                        status_pertandingan: 'belum_dimulai',
                        status_publikasi: 'draft',
                    }).fetch();

                    pertandinganDibuat.push(pertandingan);

                    sumberBabak.push({
                        type: 'match',
                        pertandingan,
                    });
                }
            }

            let ukuranBabak = bracketSize;

            // Membuat semifinal, final, dan babak selanjutnya
            while (sumberBabak.length > 1) {
                ukuranBabak /= 2;

                const sumberBerikutnya = [];

                for (let i = 0; i < sumberBabak.length; i += 2) {
                    const sumber1 = sumberBabak[i];
                    const sumber2 = sumberBabak[i + 1];

                    const pertandingan = await Pertandingan.create({
                        kelas_turnamen_id: kelasId,
                        peserta1_pendaftaran_id:
                            sumber1.type === 'bye'
                                ? sumber1.pendaftaran_id
                                : null,
                        peserta2_pendaftaran_id:
                            sumber2.type === 'bye'
                                ? sumber2.pendaftaran_id
                                : null,
                        babak: getRoundTitle(ukuranBabak),
                        nomor_pertandingan: (i / 2) + 1,
                        status_pertandingan: 'belum_dimulai',
                        status_publikasi: 'draft',
                    }).fetch();

                    pertandinganDibuat.push(pertandingan);

                    // Menghubungkan pertandingan sebelumnya ke pertandingan berikutnya
                    if (sumber1.type === 'match') {
                        await Pertandingan.updateOne({
                            id: sumber1.pertandingan.id,
                        }).set({
                            next_match_id: pertandingan.id,
                        });
                    }

                    if (sumber2.type === 'match') {
                        await Pertandingan.updateOne({
                            id: sumber2.pertandingan.id,
                        }).set({
                            next_match_id: pertandingan.id,
                        });
                    }

                    sumberBerikutnya.push({
                        type: 'match',
                        pertandingan,
                    });
                }

                sumberBabak = sumberBerikutnya;
            }

            const draw = await Draw.updateOne({ id }).set({
                status: 'published',
            });

            return res.json({
                message: 'Draw berhasil dipublikasikan dan semua pertandingan berhasil dibuat',
                data: {
                    draw,
                    pertandingan: pertandinganDibuat,
                },
            });

        } catch (error) {
            sails.log.error(error);

            if (pertandinganDibuat.length > 0) {
                await Pertandingan.destroy({
                    id: pertandinganDibuat.map(item => item.id),
                });
            }

            return res.serverError({
                message: 'Gagal memublikasikan draw',
                error: error.message,
            });
        }
    },
};