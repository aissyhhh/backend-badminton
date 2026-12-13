module.exports = function (sails) {
    return {
        initialize: function (done) {
            sails.on('lifted', function () {
                sails.log.info('Live Score socket hook berhasil diaktifkan');
                sails.io.on('connection', function (socket) {
                    sails.log.info('Socket client terhubung:', socket.id);
                    socket.on('joinLiveScore', async function (data) {
                        try {
                            const pertandinganId = Number(
                                data?.pertandinganId
                            );

                            if (
                                !Number.isInteger(pertandinganId) ||
                                pertandinganId <= 0
                            ) {
                                return socket.emit('liveScoreError', {
                                    message: 'ID pertandingan tidak valid',
                                });
                            }

                            const pertandingan = await sails.models.pertandingan.findOne({
                                id: pertandinganId,
                            });

                            if (!pertandingan) {
                                return socket.emit('liveScoreError', {
                                    message: 'Pertandingan tidak ditemukan',
                                });
                            }

                            sails.sockets.join(
                                socket,
                                `pertandingan_${pertandinganId}`
                            );

                            socket.emit('liveScoreJoined', {
                                pertandinganId,
                            });
                        } catch (error) {
                            sails.log.error(error);

                            socket.emit('liveScoreError', {
                                message: 'Gagal bergabung ke live score',
                            });
                        }
                    });
                });
            });

            return done();
        },
    };
};