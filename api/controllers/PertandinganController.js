async function validasiPesertaPertandingan(
    pesertaIds,
    kelasTurnamenId
) {
    const pesertaTerisi = pesertaIds.filter(
        (id) => id !== null && id !== undefined && id !== ''
    );

    if (
        new Set(pesertaTerisi.map(Number)).size !==
        pesertaTerisi.length
    ) {
        return 'Peserta 1 dan peserta 2 tidak boleh sama';
    }

    for (const pesertaId of pesertaTerisi) {
        const pendaftaran = await Pendaftaran.findOne({
            id: pesertaId,
        });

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

        if (
            !pembayaran ||
            pembayaran.status_pembayaran !== 'verified'
        ) {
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

    for (const pesertaId of pesertaTerisi) {
        const pertandinganLain = await Pertandingan.find({
            babak,
            kelas_turnamen_id: kelasTurnamenId,
        });

        const sudahTerdaftar = pertandinganLain.some((item) => {
            if (pertandinganId && Number(item.id) === Number(pertandinganId)) {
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
    if (!Array.isArray(penugasanWasit)) {
        return null;
    }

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
        const user = await User.findOne({
            id: wasit.wasit_id,
        });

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

    const user = await User.findOne({
        id: wasitUtama.wasit_id,
    });

    if (!user || user.role !== 'wasit' || user.status_akun !== 'aktif') {
        return 'Wasit utama harus memiliki akun aktif';
    }

    return null;
}

module.exports = {
    find: async function (req, res) {
        try {
            const pertandingan = await Pertandingan.find()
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
                        item.penugasan_wasit.map(async (tugas) => {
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
                return res.status(404).json({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            return res.json({
                message: 'Detail pertandingan berhasil diambil',
                data: pertandingan,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal mengambil detail pertandingan',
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

            if (
                !kelas_turnamen_id ||
                !babak ||
                !nomor_pertandingan
            ) {
                return res.badRequest({
                    message: 'Kelas turnamen, babak, nomor pertandingan wajib diisi',
                });
            }

            const errorValidasi = await validasiPesertaPertandingan(
                [peserta1_pendaftaran_id, peserta2_pendaftaran_id],
                kelas_turnamen_id
            );

            if (errorValidasi) {
                return res.badRequest({
                    message: errorValidasi,
                });
            }

            const errorBabak = await validasiPesertaDiBabak(
                [peserta1_pendaftaran_id, peserta2_pendaftaran_id],
                babak,
                kelas_turnamen_id
            );

            if (errorBabak) {
                return res.badRequest({
                    message: errorBabak,
                });
            }

            const errorWasit = await validasiPenugasanWasit(penugasan_wasit);

            if (errorWasit) {
                return res.badRequest({
                    message: errorWasit,
                });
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
            sails.log.error(error);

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
                return res.status(404).json({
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

            if (pertandinganLama.status_pertandingan === 'selesai') {
                return res.badRequest({
                    message: 'Pertandingan sudah selesai dan tidak dapat diperbarui',
                });
            }

            if (
                status_pertandingan === 'berlangsung' &&
                pertandinganLama.status_pertandingan !== 'berlangsung'
            ) {
                if (
                    !pertandinganLama.peserta1_pendaftaran_id ||
                    !pertandinganLama.peserta2_pendaftaran_id
                ) {
                    return res.badRequest({
                        message: 'Pertandingan harus memiliki dua peserta sebelum dimulai',
                    });
                }

                const errorWasit = await validasiWasitSebelumMulai(id);

                if (errorWasit) {
                    return res.badRequest({
                        message: errorWasit,
                    });
                }
            }

            if (pertandinganLama.status_pertandingan === 'berlangsung') {
                const pesertaBerubah =
                    (peserta1_pendaftaran_id !== undefined &&
                        Number(peserta1_pendaftaran_id) !==
                        Number(pertandinganLama.peserta1_pendaftaran_id)) ||
                    (peserta2_pendaftaran_id !== undefined &&
                        Number(peserta2_pendaftaran_id) !==
                        Number(pertandinganLama.peserta2_pendaftaran_id));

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
            }

            const kelasId =
                kelas_turnamen_id !== undefined
                    ? kelas_turnamen_id
                    : pertandinganLama.kelas_turnamen_id;

            const peserta1Id =
                peserta1_pendaftaran_id !== undefined
                    ? peserta1_pendaftaran_id
                    : pertandinganLama.peserta1_pendaftaran_id;

            const peserta2Id =
                peserta2_pendaftaran_id !== undefined
                    ? peserta2_pendaftaran_id
                    : pertandinganLama.peserta2_pendaftaran_id;

            const errorValidasi = await validasiPesertaPertandingan(
                [peserta1Id, peserta2Id],
                kelasId
            );

            if (errorValidasi) {
                return res.badRequest({
                    message: errorValidasi,
                });
            }

            const errorBabak = await validasiPesertaDiBabak(
                [peserta1Id, peserta2Id],
                babak !== undefined ? babak : pertandinganLama.babak,
                kelasId,
                id
            );

            if (errorBabak) {
                return res.badRequest({
                    message: errorBabak,
                });
            }

            const errorWasit = await validasiPenugasanWasit(penugasan_wasit);

            if (errorWasit) {
                return res.badRequest({
                    message: errorWasit,
                });
            }

            const pertandingan = await Pertandingan.updateOne({ id }).set({
                kelas_turnamen_id,
                lapangan_id,
                peserta1_pendaftaran_id,
                peserta2_pendaftaran_id,
                babak,
                nomor_pertandingan,
                tanggal_pertandingan,
                waktu_pertandingan,
                status_pertandingan,
            });

            if (Array.isArray(penugasan_wasit)) {
                await PenugasanWasit.destroy({
                    pertandingan_id: id,
                });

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
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal memperbarui pertandingan',
            });
        }
    },

    destroy: async function (req, res) {
        try {
            const id = req.param('id');

            const pertandingan = await Pertandingan.findOne({ id });

            if (!pertandingan) {
                return res.status(404).json({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            await PenugasanWasit.destroy({
                pertandingan_id: id,
            });

            await GamePertandingan.destroy({
                pertandingan_id: id,
            });

            await Pertandingan.destroyOne({ id });

            return res.json({
                message: 'Pertandingan berhasil dihapus',
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal menghapus pertandingan',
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
                return res.status(404).json({
                    message: 'Pertandingan tidak ditemukan',
                });
            }

            return res.json({
                message: 'Live score berhasil diambil',
                data: pertandingan,
            });

        } catch (error) {
            sails.log.error(error);

            return res.serverError({
                message: 'Gagal mengambil live score',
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
                return res.status(404).json({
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

            const selisih = Math.abs(skor_peserta1 - skor_peserta2);
            const skorTertinggi = Math.max(skor_peserta1, skor_peserta2);

            let pemenangGame = null;

            if (
                skorTertinggi === 30 ||
                (skorTertinggi >= 21 && selisih >= 2)
            ) {
                pemenangGame =
                    skor_peserta1 > skor_peserta2 ? 1 : 2;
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
                game = await GamePertandingan.updateOne({
                    id: game.id,
                }).set({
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
                    if (skor1 > skor2) {
                        kemenanganPeserta1++;
                    } else {
                        kemenanganPeserta2++;
                    }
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

                if (pertandinganBerikutnya.status_pertandingan !== 'belum_dimulai') {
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

            await Pertandingan.updateOne({
                id: pertandinganId,
            }).set(updateData);

            if (pertandinganBerikutnya && dataPesertaBerikutnya) {
                await Pertandingan.updateOne({
                    id: pertandinganBerikutnya.id,
                }).set(dataPesertaBerikutnya);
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
    },

};
