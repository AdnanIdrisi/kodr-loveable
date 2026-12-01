import mongoose from "mongoose"

const projectSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    previewStatus: {
        type: String,
        enum: [ "not_started", 'pending', 'running', 'failed' ],
        default: 'not_started'
    },
    isPreviewPublic: {
        type: Boolean,
        default: false,
        select: false
    },
    deployStatus: {
        type: String,
        enum: [ "not_started", 'pending', 'success', 'failed' ],
        default: 'not_started'
    },
    isDeleted: {
        type: Boolean,
        default: false,
        select: false
    },

})