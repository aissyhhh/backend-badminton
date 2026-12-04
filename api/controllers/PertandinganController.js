async function validasiPesertaPertandingan(pesertaIds, kelasTurnamenId) {
    const pesertaTerisi = pesertaIds.filter(
        (id) => id !== null && id !== undefined && id !== ''
    );

    if (new Set(pesertaTerisi.map(Number)).size !== pesertaTerisi.length) {
        return 'Peserta 1 dan peserta 2 tidak boleh sama';
    }

    for (const pesertaId of pesertaTerisi) {
        const pendaftaran = await Pendaftaran.findOne({ id: pesertaId });

        if (!pendaftaran) {
            return `Pendaftaran dengan ID ${pesertaId} tidak ditemukan`;
        }

        if (pendaftaran.status_pendaftaran !== 'confirmed') {
            return `Pendaftaran ID ${pesertaId} belum dikonfirmasi admin`;
        }

        if (
            Number(pendaftaran.kelas_turnamen_id) !==
            Number(kelasTurnamenId)
        ) {
            return `Pendaftaran ID ${pesertaId} bukan dari kelas turnamen ini`;
        }

        const pembayaran = await Pembayaran.findOne({
            pendaftaran_id: pesertaId,
        });

        if (!pembayaran || pembayaran.status_pembayaran !== 'verified') {
            return `Pembayaran pendaftaran ID ${pesertaId} belum diverifikasi`;
        }
    }

    return null;
}

async function validasiPesertaDiBabak(
    pesertaIds,
    babak,
    kelasTurnamenId,
    pertandinganId = null
) {
    const pesertaTerisi = pesertaIds.filter(
        (id) => id !== null && id !== undefined && id !== ''
    );

    const pertandinganLain = await Pertandingan.find({
        babak,
        kelas_turnamen_id: kelasTurnamenId,
    });

    for (const pesertaId of pesertaTerisi) {
        const sudahTerdaftar = pertandinganLain.some((item) => {
            if (
                pertandinganId &&
                Number(item.id) === Number(pertandinganId)
            ) {
                return false;
            }

            return (
                Number(item.peserta1_pendaftaran_id) === Number(pesertaId) ||
                Number(item.peserta2_pendaftaran_id) === Number(pesertaId)
            );
        });

        if (sudahTerdaftar) {
            return `Peserta dengan ID ${pesertaId} sudah terdaftar di babak ${babak}`;
        }
    }

    return null;
}

async function validasiPenugasanWasit(penugasanWasit) {
    if (!Array.isArray(penugasanWasit)) return null;

    const jumlahWasitUtama = penugasanWasit.filter(
        (wasit) => wasit.peran === 'wasit_utama'
    ).length;

    if (jumlahWasitUtama > 1) {
        return 'Satu pertandingan hanya boleh memiliki satu wasit utama';
    }

    const daftarWasit = penugasanWasit.map(
        (wasit) => Number(wasit.wasit_id)
    );

    if (new Set(daftarWasit).size !== daftarWasit.length) {
        return 'Wasit yang sama tidak boleh ditugaskan lebih dari satu kali dalam pertandingan';
    }

    for (const wasit of penugasanWasit) {
        const user = await User.findOne({ id: wasit.wasit_id });

        if (!user) {
            return `Akun wasit dengan ID ${wasit.wasit_id} tidak ditemukan`;
        }

        if (user.role !== 'wasit') {
            return `User ID ${wasit.wasit_id} bukan akun wasit`;
        }

        if (user.status_akun !== 'aktif') {
            return `Akun wasit ID ${wasit.wasit_id} sedang nonaktif`;
        }
    }

    return null;
}

async function validasiWasitSebelumMulai(pertandinganId) {
    const penugasan = await PenugasanWasit.find({
        pertandingan_id: pertandinganId,
    });

    const wasitUtama = penugasan.find(
        (wasit) => wasit.peran === 'wasit_utama'
    );

    if (!wasitUtama) {
        return 'Pertandingan harus memiliki wasit utama sebelum dimulai';
    }

    const user = await User.findOne({ id: wasitUtama.wasit_id });

    if (!user || user.role !== 'wasit' || user.status_akun !== 'aktif') {
        return 'Wasit utama harus memiliki akun aktif';
    }

    return null;
}

async function perbaruiRankPemain() {
    const semuaPemain = await Player.find();

    const kelompokSektor = {};

    for (const pemain of semuaPemain) {
        if (!pemain.sektor) {
            await Player.updateOne({ id: pemain.id }).set({ rank: 0 });
            continue;
        }

        if (!kelompokSektor[pemain.sektor]) {
            kelompokSektor[pemain.sektor] = [];
        }

        kelompokSektor[pemain.sektor].push(pemain);
    }

    for (const sektor of Object.keys(kelompokSektor)) {
        const pemainSektor = kelompokSektor[sektor];

        pemainSektor.sort(
            (a, b) => Number(b.point || 0) - Number(a.point || 0)
        );

        let rank = 0;
        let previousPoint = null;

        for (let i = 0; i < pemainSektor.length; i++) {
            const pemain = pemainSektor[i];
            const point = Number(pemain.point || 0);

            if (point <= 0) {
                rank = 0;
            } else if (point !== previousPoint) {
                rank = i + 1;
            }

            await Player.updateOne({ id: pemain.id }).set({
                rank,
            });

            previousPoint = point;
        }
    }

    sails.log.info('Rank seluruh pemain berhasil diperbarui');
}

async function berikanPoinKelas(kelasTurnamenId) {
    const kelas = await KelasTurnamen.findOne({
        id: kelasTurnamenId,
    });

    if (!kelas || kelas.poin_diberikan) return;

    const pertandingan = await Pertandingan.find({
        kelas_turnamen_id: kelasTurnamenId,
    });

    const pertandinganAktif = pertandingan.filter(
        (item) =>
            item.peserta1_pendaftaran_id &&
            item.peserta2_pendaftaran_id
    );

    if (
        pertandinganAktif.length === 0 ||
        pertandinganAktif.some(
            (item) => item.status_pertandingan !== 'selesai'
        )
    ) {
        return;
    }

    const daftarPoin = {};

    const poinBabak = {
        'Final': 800,
        'Semifinal': 600,
        'Quarter Final': 400,
        'Round of 16': 200,
        'Round of 32': 100,
        'Round of 64': 50,
    };

    for (const item of pertandinganAktif) {
        if (
            !item.pemenang_pendaftaran_id ||
            (
                Number(item.pemenang_pendaftaran_id) !== Number(item.peserta1_pendaftaran_id) &&
                Number(item.pemenang_pendaftaran_id) !== Number(item.peserta2_pendaftaran_id)
            )
        ) {
            throw new Error(`Pemenang pertandingan ${item.id} tidak valid`);
        }
        const pesertaKalah =
            Number(item.pemenang_pendaftaran_id) ===
                Number(item.peserta1_pendaftaran_id)
                ? item.peserta2_pendaftaran_id
                : item.peserta1_pendaftaran_id;

        const poin = poinBabak[item.babak];

        if (poin === undefined) {
            throw new Error(`Poin untuk babak ${item.babak} belum diatur`);
        }

        daftarPoin[pesertaKalah] = poin;
    }

    const final = pertandinganAktif.find(
        (item) => item.babak === 'Final'
    );

    if (final && final.pemenang_pendaftaran_id) {
        daftarPoin[final.pemenang_pendaftaran_id] = 1000;
    }

    for (const [pendaftaranId, poin] of Object.entries(daftarPoin)) {
        const peserta = await PesertaPendaftaran.find({
            pendaftaran_id: Number(pendaftaranId),
        });

        for (const item of peserta) {
            if (!item.player_id) continue;

            const player = await Player.findOne({
                id: item.player_id,
            });

            if (player) {
                await Player.updateOne({
                    id: player.id,
                }).set({
                    point: (player.point || 0) + poin,
                });
            }
        }
    }

    await KelasTurnamen.updateOne({
        id: kelasTurnamenId,
    }).set({
        poin_diberikan: true,
    });
    await perbaruiRankPemain();
}

module.exports = {
    find: async function (req, res) {
        try {
            const filter = {};

            if (req.query.kelas_turnamen_id) {
                filter.kelas_turnamen_id = Number(
                    req.query.kelas_turnamen_id
                );
            }

            if (req.query.status_publikasi) {
                filter.status_publikasi = req.query.status_publikasi;
            }

            const pertandingan = await Pertandingan.find(filter)
                .populate('kelas_turnamen_id')
                .populate('lapangan_id')
                .populate('penugasan_wasit')
                .populate('game_pertandingan')
                .sort('id DESC');

            const data = await Promise.all(
                pertandingan.map(async (item) => {
                    const peserta1 = item.peserta1_pendaftaran_id
                        ? await PesertaPendaftaran.find({
                            pendaftaran_id: item.peserta1_pendaftaran_id,
                        })
                        : [];

                    const peserta2 = item.peserta2_pendaftaran_id
                        ? await PesertaPendaftaran.find({
                            pendaftaran_id: item.peserta2_pendaftaran_id,
                        })
                        : [];

                    const wasit = await Promise.all(
                        (item.penugasan_wasit || []).map(async (tugas) => {
                            const user = await User.findOne({
                                id: tugas.wasit_id,
                            });

                            return {
                                ...tugas,
                                nama: user ? user.name : 'Wasit tidak ditemukan',
                            };
                        })
                    );

                    const turnamen = item.kelas_turnamen_id
                        ? await Turnamen.findOne({
                            id: item.kelas_turnamen_id.turnamen_id,
                        })
                        : null;

                    return {
                        ...item,
                        turnamen,
                        peserta1,
                        peserta2,
                        penugasan_wasit: wasit,
                    };
                })
            );

            return res.json({
                message: 'Data pertandingan berhasil diambil',
                data,
            });
        } catch (error) {
            sails.log.error('ERROR FIND PERTANDINGAN:', error);

            return res.serverError({
                message: 'Gagal mengambil data pertandingan',
                error: error.message,
            });
        }
    },

    findOne: async function (req, res) {
        try {
            const pertandingan = await Pertandingan.findOne({
                id: req.param('id'),
            })
                .populate('kelas_turnamen_id')
                .populate('lapangan_id')
                .populate('penugasan_wasit')
                .populate('game_pertandingan');

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            const peserta1 = pertandingan.peserta1_pendaftaran_id
                ? await PesertaPendaftaran.find({
                    pendaftaran_id: pertandingan.peserta1_pendaftaran_id,
                })
                : [];

            const peserta2 = pertandingan.peserta2_pendaftaran_id
                ? await PesertaPendaftaran.find({
                    pendaftaran_id: pertandingan.peserta2_pendaftaran_id,
                })
                : [];

            const wasit = await Promise.all(
                (pertandingan.penugasan_wasit || []).map(async (tugas) => {
                    const user = await User.findOne({
                        id: tugas.wasit_id,
                    });

                    return {
                        ...tugas,
                        nama: user ? user.name : 'Wasit tidak ditemukan',
                    };
                })
            );

            const turnamen = pertandingan.kelas_turnamen_id
                ? await Turnamen.findOne({
                    id: pertandingan.kelas_turnamen_id.turnamen_id,
                })
                : null;

            return res.json({
                message: 'Detail pertandingan berhasil diambil',
                data: {
                    ...pertandingan,
                    turnamen,
                    peserta1,
                    peserta2,
                    penugasan_wasit: wasit,
                },
            });
        } catch (error) {
            sails.log.error('ERROR DETAIL PERTANDINGAN:', error);

            return res.serverError({
                message: 'Gagal mengambil detail pertandingan',
                error: error.message,
            });
        }
    },

    create: async function (req, res) {
        try {
            const {
                kelas_turnamen_id,
                lapangan_id,
                peserta1_pendaftaran_id,
                peserta2_pendaftaran_id,
                babak,
                nomor_pertandingan,
                tanggal_pertandingan,
                waktu_pertandingan,
                penugasan_wasit,
            } = req.body;

            if (!kelas_turnamen_id || !babak || !nomor_pertandingan) {
                return res.badRequest({
                    message: 'Kelas turnamen, babak, nomor pertandingan wajib diisi',
                });
            }

            const errorValidasi = await validasiPesertaPertandingan(
                [peserta1_pendaftaran_id, peserta2_pendaftaran_id],
                kelas_turnamen_id
            );

            if (errorValidasi) {
                return res.badRequest({ message: errorValidasi });
            }

            const errorBabak = await validasiPesertaDiBabak(
                [peserta1_pendaftaran_id, peserta2_pendaftaran_id],
                babak,
                kelas_turnamen_id
            );

            if (errorBabak) {
                return res.badRequest({ message: errorBabak });
            }

            const errorWasit = await validasiPenugasanWasit(penugasan_wasit);

            if (errorWasit) {
                return res.badRequest({ message: errorWasit });
            }

            const pertandingan = await Pertandingan.create({
                kelas_turnamen_id,
                lapangan_id,
                peserta1_pendaftaran_id,
                peserta2_pendaftaran_id,
                babak,
                nomor_pertandingan,
                tanggal_pertandingan,
                waktu_pertandingan,
                status_pertandingan: 'belum_dimulai',
                status_publikasi: 'draft',
            }).fetch();

            if (Array.isArray(penugasan_wasit)) {
                for (const wasit of penugasan_wasit) {
                    await PenugasanWasit.create({
                        pertandingan_id: pertandingan.id,
                        wasit_id: wasit.wasit_id,
                        peran: wasit.peran,
                    });
                }
            }

            return res.status(201).json({
                message: 'Pertandingan berhasil dibuat',
                data: pertandingan,
            });
        } catch (error) {
            sails.log.error('ERROR CREATE PERTANDINGAN:', error);

            return res.serverError({
                message: 'Gagal membuat pertandingan',
                error: error.message,
            });
        }
    },

    update: async function (req, res) {
        try {
            const id = req.param('id');
            const pertandinganLama = await Pertandingan.findOne({ id });

            if (!pertandinganLama) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            const {
                kelas_turnamen_id,
                lapangan_id,
                peserta1_pendaftaran_id,
                peserta2_pendaftaran_id,
                babak,
                nomor_pertandingan,
                tanggal_pertandingan,
                waktu_pertandingan,
                status_pertandingan,
                penugasan_wasit,
            } = req.body;

            if (req.me && req.me.role === 'wasit') {
                const keys = Object.keys(req.body);

                if (
                    keys.length !== 1 ||
                    keys[0] !== 'status_pertandingan' ||
                    req.body.status_pertandingan !== 'berlangsung'
                ) {
                    return res.forbidden({
                        message: 'Wasit hanya boleh memulai pertandingan',
                    });
                }
            }

            if (pertandinganLama.status_pertandingan === 'selesai') {
                return res.badRequest({
                    message: 'Pertandingan sudah selesai dan tidak dapat diperbarui',
                });
            }

            const kelasId = kelas_turnamen_id !== undefined
                ? kelas_turnamen_id
                : pertandinganLama.kelas_turnamen_id;

            const peserta1Id = peserta1_pendaftaran_id !== undefined
                ? peserta1_pendaftaran_id
                : pertandinganLama.peserta1_pendaftaran_id;

            const peserta2Id = peserta2_pendaftaran_id !== undefined
                ? peserta2_pendaftaran_id
                : pertandinganLama.peserta2_pendaftaran_id;

            if (pertandinganLama.status_pertandingan === 'berlangsung') {
                const pesertaBerubah =
                    Number(peserta1Id) !== Number(pertandinganLama.peserta1_pendaftaran_id) ||
                    Number(peserta2Id) !== Number(pertandinganLama.peserta2_pendaftaran_id);

                if (pesertaBerubah) {
                    return res.badRequest({
                        message: 'Peserta tidak dapat diubah karena pertandingan sedang berlangsung',
                    });
                }

                if (penugasan_wasit !== undefined) {
                    return res.badRequest({
                        message: 'Penugasan wasit tidak dapat diubah karena pertandingan sedang berlangsung',
                    });
                }

                if (
                    lapangan_id !== undefined ||
                    tanggal_pertandingan !== undefined ||
                    waktu_pertandingan !== undefined
                ) {
                    return res.badRequest({
                        message: 'Jadwal dan lapangan tidak dapat diubah karena pertandingan sedang berlangsung',
                    });
                }
            }

            if (
                status_pertandingan === 'berlangsung' &&
                pertandinganLama.status_pertandingan !== 'berlangsung'
            ) {
                if (!peserta1Id || !peserta2Id) {
                    return res.badRequest({
                        message: 'Pertandingan harus memiliki dua peserta sebelum dimulai',
                    });
                }

                const errorWasit = await validasiWasitSebelumMulai(id);

                if (errorWasit) {
                    return res.badRequest({ message: errorWasit });
                }
            }

            const errorValidasi = await validasiPesertaPertandingan(
                [peserta1Id, peserta2Id],
                kelasId
            );

            if (errorValidasi) {
                return res.badRequest({ message: errorValidasi });
            }

            const babakId = babak !== undefined ? babak : pertandinganLama.babak;

            const errorBabak = await validasiPesertaDiBabak(
                [peserta1Id, peserta2Id],
                babakId,
                kelasId,
                id
            );

            if (errorBabak) {
                return res.badRequest({ message: errorBabak });
            }

            if (penugasan_wasit !== undefined) {
                const errorWasit = await validasiPenugasanWasit(penugasan_wasit);

                if (errorWasit) {
                    return res.badRequest({ message: errorWasit });
                }
            }

            const dataUpdate = {};

            if (kelas_turnamen_id !== undefined) dataUpdate.kelas_turnamen_id = kelas_turnamen_id;
            if (lapangan_id !== undefined) dataUpdate.lapangan_id = lapangan_id;
            if (peserta1_pendaftaran_id !== undefined) dataUpdate.peserta1_pendaftaran_id = peserta1_pendaftaran_id;
            if (peserta2_pendaftaran_id !== undefined) dataUpdate.peserta2_pendaftaran_id = peserta2_pendaftaran_id;
            if (babak !== undefined) dataUpdate.babak = babak;
            if (nomor_pertandingan !== undefined) dataUpdate.nomor_pertandingan = nomor_pertandingan;
            if (tanggal_pertandingan !== undefined) dataUpdate.tanggal_pertandingan = tanggal_pertandingan;
            if (waktu_pertandingan !== undefined) dataUpdate.waktu_pertandingan = waktu_pertandingan;
            if (status_pertandingan !== undefined) dataUpdate.status_pertandingan = status_pertandingan;

            const pertandingan = await Pertandingan.updateOne({ id }).set(dataUpdate);
            if (
                status_pertandingan === 'berlangsung' &&
                pertandinganLama.status_pertandingan !== 'berlangsung'
            ) {
                sails.sockets.broadcast(
                    `pertandingan_${id}`,
                    'matchStatusUpdated',
                    {
                        pertandingan_id: Number(id),
                        status_pertandingan: pertandingan.status_pertandingan,
                    }
                );
            }

            if (Array.isArray(penugasan_wasit)) {
                await PenugasanWasit.destroy({ pertandingan_id: id });

                for (const wasit of penugasan_wasit) {
                    await PenugasanWasit.create({
                        pertandingan_id: id,
                        wasit_id: wasit.wasit_id,
                        peran: wasit.peran,
                    });
                }
            }

            return res.json({
                message: 'Pertandingan berhasil diperbarui',
                data: pertandingan,
            });
        } catch (error) {
            sails.log.error('ERROR UPDATE PERTANDINGAN:', error);

            return res.serverError({
                message: 'Gagal memperbarui pertandingan',
                error: error.message,
            });
        }
    },

    publish: async function (req, res) {
        try {
            const id = req.param('id');
            const pertandingan = await Pertandingan.findOne({ id });

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            if (pertandingan.status_publikasi === 'published') {
                return res.badRequest({
                    message: 'Pertandingan sudah dipublikasikan',
                });
            }

            if (pertandingan.status_pertandingan !== 'belum_dimulai') {
                return res.badRequest({
                    message: 'Hanya pertandingan yang belum dimulai yang bisa dipublikasikan',
                });
            }

            if (
                !pertandingan.lapangan_id ||
                !pertandingan.tanggal_pertandingan ||
                !pertandingan.waktu_pertandingan
            ) {
                return res.badRequest({
                    message: 'Lapangan, tanggal, dan waktu pertandingan harus diatur terlebih dahulu',
                });
            }

            if (
                !pertandingan.peserta1_pendaftaran_id ||
                !pertandingan.peserta2_pendaftaran_id
            ) {
                return res.badRequest({
                    message: 'Pertandingan harus memiliki dua peserta sebelum dipublikasikan',
                });
            }

            const errorValidasi = await validasiPesertaPertandingan(
                [
                    pertandingan.peserta1_pendaftaran_id,
                    pertandingan.peserta2_pendaftaran_id,
                ],
                pertandingan.kelas_turnamen_id
            );

            if (errorValidasi) {
                return res.badRequest({ message: errorValidasi });
            }

            const draw = await Draw.findOne({
                kelas_turnamen_id: pertandingan.kelas_turnamen_id,
            });

            if (!draw || draw.status !== 'published') {
                return res.badRequest({
                    message: 'Draw harus dipublikasikan terlebih dahulu',
                });
            }

            const data = await Pertandingan.updateOne({ id }).set({
                status_publikasi: 'published',
            });

            return res.json({
                message: 'Pertandingan berhasil dipublikasikan',
                data,
            });
        } catch (error) {
            sails.log.error('ERROR PUBLISH PERTANDINGAN:', error);

            return res.serverError({
                message: 'Gagal memublikasikan pertandingan',
                error: error.message,
            });
        }
    },

    unpublish: async function (req, res) {
        try {
            const id = req.param('id');
            const pertandingan = await Pertandingan.findOne({ id });

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            if (pertandingan.status_publikasi !== 'published') {
                return res.badRequest({
                    message: 'Pertandingan belum dipublikasikan',
                });
            }

            if (pertandingan.status_pertandingan !== 'belum_dimulai') {
                return res.badRequest({
                    message: 'Pertandingan yang sudah dimulai atau selesai tidak dapat disembunyikan',
                });
            }

            const data = await Pertandingan.updateOne({ id }).set({
                status_publikasi: 'draft',
            });

            return res.json({
                message: 'Pertandingan berhasil disembunyikan',
                data,
            });
        } catch (error) {
            sails.log.error('ERROR UNPUBLISH PERTANDINGAN:', error);

            return res.serverError({
                message: 'Gagal menyembunyikan pertandingan',
                error: error.message,
            });
        }
    },

    destroy: async function (req, res) {
        try {
            const id = req.param('id');
            const pertandingan = await Pertandingan.findOne({ id });

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            await PenugasanWasit.destroy({ pertandingan_id: id });
            await GamePertandingan.destroy({ pertandingan_id: id });
            await Pertandingan.destroyOne({ id });

            return res.json({
                message: 'Pertandingan berhasil dihapus',
            });
        } catch (error) {
            sails.log.error('ERROR DELETE PERTANDINGAN:', error);

            return res.serverError({
                message: 'Gagal menghapus pertandingan',
                error: error.message,
            });
        }
    },

    getLiveScore: async function (req, res) {
        try {
            const pertandinganId = req.param('pertandinganId');

            const pertandingan = await Pertandingan.findOne({
                id: pertandinganId,
            })
                .populate('kelas_turnamen_id')
                .populate('game_pertandingan')
                .populate('penugasan_wasit');

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            return res.json({
                message: 'Live score berhasil diambil',
                data: pertandingan,
            });
        } catch (error) {
            sails.log.error('ERROR GET LIVE SCORE:', error);

            return res.serverError({
                message: 'Gagal mengambil live score',
                error: error.message,
            });
        }
    },

    updateLiveScore: async function (req, res) {
        try {
            const pertandinganId = req.param('pertandinganId');
            const { nomor_game, skor_peserta1, skor_peserta2 } = req.body;

            if (
                !Number.isInteger(nomor_game) ||
                nomor_game < 1 ||
                nomor_game > 3 ||
                !Number.isInteger(skor_peserta1) ||
                !Number.isInteger(skor_peserta2) ||
                skor_peserta1 < 0 ||
                skor_peserta2 < 0 ||
                skor_peserta1 > 30 ||
                skor_peserta2 > 30
            ) {
                return res.badRequest({
                    message: 'Nomor game 1-3 dan skor harus berupa bilangan bulat 0-30',
                });
            }

            if (skor_peserta1 === 30 && skor_peserta2 === 30) {
                return res.badRequest({
                    message: 'Skor 30-30 tidak valid',
                });
            }

            const pertandingan = await Pertandingan.findOne({
                id: pertandinganId,
            });

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            if (pertandingan.status_pertandingan === 'selesai') {
                return res.badRequest({
                    message: 'Pertandingan sudah selesai',
                });
            }

            if (
                !pertandingan.peserta1_pendaftaran_id ||
                !pertandingan.peserta2_pendaftaran_id
            ) {
                return res.badRequest({
                    message: 'Pertandingan harus memiliki dua peserta sebelum skor diinput',
                });
            }

            if (pertandingan.status_publikasi !== 'published') {
                return res.badRequest({
                    message: 'Pertandingan harus dipublikasikan sebelum skor diinput',
                });
            }

            const selisih = Math.abs(skor_peserta1 - skor_peserta2);
            const skorTertinggi = Math.max(skor_peserta1, skor_peserta2);

            let pemenangGame = null;

            if (
                skorTertinggi === 30 ||
                (skorTertinggi >= 21 && selisih >= 2)
            ) {
                pemenangGame = skor_peserta1 > skor_peserta2 ? 1 : 2;
            }

            let game = await GamePertandingan.findOne({
                pertandingan_id: pertandinganId,
                nomor_game,
            });

            if (!game) {
                game = await GamePertandingan.create({
                    pertandingan_id: pertandinganId,
                    nomor_game,
                    skor_peserta1,
                    skor_peserta2,
                }).fetch();
            } else {
                game = await GamePertandingan.updateOne({ id: game.id }).set({
                    skor_peserta1,
                    skor_peserta2,
                });
            }

            const semuaGame = await GamePertandingan.find({
                pertandingan_id: pertandinganId,
            });

            let kemenanganPeserta1 = 0;
            let kemenanganPeserta2 = 0;

            for (const item of semuaGame) {
                const skor1 = item.skor_peserta1;
                const skor2 = item.skor_peserta2;
                const tertinggi = Math.max(skor1, skor2);
                const selisihSkor = Math.abs(skor1 - skor2);

                if (
                    tertinggi >= 21 &&
                    (tertinggi === 30 || selisihSkor >= 2)
                ) {
                    if (skor1 > skor2) kemenanganPeserta1++;
                    else kemenanganPeserta2++;
                }
            }

            let pemenang = null;
            let status = 'berlangsung';

            if (kemenanganPeserta1 >= 2) {
                pemenang = pertandingan.peserta1_pendaftaran_id;
                status = 'selesai';
            } else if (kemenanganPeserta2 >= 2) {
                pemenang = pertandingan.peserta2_pendaftaran_id;
                status = 'selesai';
            }

            let pertandinganBerikutnya = null;
            let dataPesertaBerikutnya = null;

            if (pemenang !== null && pertandingan.next_match_id) {
                pertandinganBerikutnya = await Pertandingan.findOne({
                    id: pertandingan.next_match_id,
                });

                if (!pertandinganBerikutnya) {
                    return res.notFound({
                        message: 'Pertandingan berikutnya tidak ditemukan',
                    });
                }

                if (
                    pertandinganBerikutnya.status_pertandingan !== 'belum_dimulai'
                ) {
                    return res.badRequest({
                        message: 'Pertandingan berikutnya sudah dimulai atau selesai',
                    });
                }

                const peserta1 = pertandinganBerikutnya.peserta1_pendaftaran_id;
                const peserta2 = pertandinganBerikutnya.peserta2_pendaftaran_id;

                if (
                    Number(peserta1) === Number(pemenang) ||
                    Number(peserta2) === Number(pemenang)
                ) {
                    dataPesertaBerikutnya = null;
                } else if (!peserta1) {
                    dataPesertaBerikutnya = {
                        peserta1_pendaftaran_id: pemenang,
                    };
                } else if (!peserta2) {
                    dataPesertaBerikutnya = {
                        peserta2_pendaftaran_id: pemenang,
                    };
                } else {
                    return res.badRequest({
                        message: 'Kedua slot pertandingan berikutnya sudah terisi',
                    });
                }
            }

            const updateData = {
                status_pertandingan: status,
            };

            if (pemenang !== null) {
                updateData.pemenang_pendaftaran_id = pemenang;
            }

            await Pertandingan.updateOne({ id: pertandinganId }).set(updateData);

            if (pertandinganBerikutnya && dataPesertaBerikutnya) {
                await Pertandingan.updateOne({
                    id: pertandinganBerikutnya.id,
                }).set(dataPesertaBerikutnya);
            }

            if (pemenang !== null) {
                try {
                    await berikanPoinKelas(pertandingan.kelas_turnamen_id);
                } catch (error) {
                    sails.log.error('ERROR MEMBERIKAN POIN:', error);
                }
            }

            sails.sockets.broadcast(
                `pertandingan_${pertandinganId}`,
                'liveScoreUpdated',
                {
                    pertandingan_id: Number(pertandinganId),
                    game,
                    kemenangan: {
                        peserta1: kemenanganPeserta1,
                        peserta2: kemenanganPeserta2,
                    },
                    pemenang_game: pemenangGame,
                    pemenang_pertandingan: pemenang,
                    status_pertandingan: status,
                }
            );

            return res.json({
                message: 'Live score berhasil diperbarui',
                data: {
                    game,
                    kemenangan: {
                        peserta1: kemenanganPeserta1,
                        peserta2: kemenanganPeserta2,
                    },
                    pemenang_game: pemenangGame,
                    pemenang_pertandingan: pemenang,
                    status_pertandingan: status,
                    pertandingan_berikutnya: pertandinganBerikutnya
                        ? await Pertandingan.findOne({
                            id: pertandinganBerikutnya.id,
                        })
                        : null,
                },
            });
        } catch (error) {
            sails.log.error('ERROR UPDATE LIVE SCORE:', error);

            return res.serverError({
                message: 'Gagal memperbarui live score',
                error: error.message,
            });
        }
    },

    subscribeLiveScore: async function (req, res) {
        try {
            const pertandinganId = req.params.pertandinganId;

            const pertandingan = await Pertandingan.findOne({
                id: pertandinganId,
            });

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            const room = `pertandingan_${pertandinganId}`;

            await sails.sockets.join(req, room);

            return res.json({
                message: 'Berhasil bergabung ke live score pertandingan',
                room,
            });
        } catch (error) {
            sails.log.error('ERROR SUBSCRIBE LIVE SCORE:', error);

            return res.serverError({
                message: 'Gagal bergabung ke live score',
                error: error.message,
            });
        }
    },

    getFaults: async function (req, res) {
        try {
            const pertandinganId = req.params.pertandinganId;

            const pertandingan = await Pertandingan.findOne({
                id: pertandinganId,
            });

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            return res.ok({
                success: true,
                data: pertandingan.riwayat_pelanggaran || [],
            });
        } catch (error) {
            return res.serverError({
                message: 'Gagal mengambil riwayat pelanggaran',
            });
        }
    },

    addFault: async function (req, res) {
        try {
            const pertandinganId = req.params.pertandinganId;

            const {
                pemain_pendaftaran_id,
                jenis_pelanggaran,
                nomor_game,
            } = req.body;

            const pertandingan = await Pertandingan.findOne({
                id: pertandinganId,
            });

            if (!pertandingan) {
                return res.notFound({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            const pemainId = Number(pemain_pendaftaran_id);
            const game = Number(nomor_game);

            if (
                ![pertandingan.peserta1_pendaftaran_id, pertandingan.peserta2_pendaftaran_id]
                    .map(Number)
                    .includes(pemainId)
            ) {
                return res.badRequest({
                    message: 'Pemain tidak terdaftar dalam pertandingan ini',
                });
            }

            if (!jenis_pelanggaran || !Number.isInteger(game) || game < 1 || game > 3) {
                return res.badRequest({
                    message: 'Data pelanggaran tidak valid',
                });
            }

            const riwayat = pertandingan.riwayat_pelanggaran || [];

            const pelanggaranBaru = {
                id: Date.now(),
                pemain_pendaftaran_id: pemainId,
                jenis_pelanggaran,
                nomor_game: game,
                waktu: new Date().toISOString(),
            };

            riwayat.push(pelanggaranBaru);

            const updated = await Pertandingan.updateOne({
                id: pertandinganId,
            }).set({
                riwayat_pelanggaran: riwayat,
            });

            return res.ok({
                success: true,
                message: 'Pelanggaran berhasil disimpan',
                data: updated.riwayat_pelanggaran,
            });
        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal menyimpan pelanggaran',
            });
        }
    },
};