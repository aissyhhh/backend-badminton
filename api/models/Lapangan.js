module.exports = {
    tableName: 'lapangan',
    
    attributes: {
        turnamen_id: {
            model: "turnamen",
            required: true,
        },

        nama_lapangan: {
            type: "string",
            required: true,
        },

        status: {
            type: "string",
            isIn: ["aktif", "nonaktif"],
            defaultsTo: "aktif",
        },

        pertandingan: {
            collection: "pertandingan",
            via: "lapangan_id",
        },
    },
};
