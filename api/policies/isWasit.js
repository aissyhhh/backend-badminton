module.exports = async function (req, res, proceed) {
  try {
    const user = req.me;

    if (!user) {
      return res.status(401).json({
        message: 'Silakan login terlebih dahulu',
      });
    }

    if (user.role !== 'wasit') {
      return res.forbidden({
        message: 'Akses hanya untuk wasit',
      });
    }

    const isLiveScore = [
      'pertandingan/getlivescore',
      'pertandingan/updatelivescore',
    ].includes(req.options.action);

    if (!isLiveScore) {
      return proceed();
    }

    const pertandinganId = req.param('pertandinganId');

    if (!pertandinganId) {
      return res.badRequest({
        message: 'ID pertandingan wajib diisi',
      });
    }

    const penugasan = await PenugasanWasit.findOne({
      pertandingan_id: pertandinganId,
      wasit_id: user.id,
      peran: 'wasit_utama',
    });

    if (!penugasan) {
      return res.forbidden({
        message: 'Kamu bukan wasit utama pada pertandingan ini',
      });
    }

    return proceed();

  } catch (error) {
    sails.log.error(error);

    return res.serverError({
      message: 'Gagal memeriksa hak akses wasit',
    });
  }
};