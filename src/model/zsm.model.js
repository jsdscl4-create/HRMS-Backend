import mongoose from "mongoose";

const zsmSchema = new mongoose.Schema({
    code: {
        type: String,
        required: true
    },
    ZsmName: {
        type: String,
        required: true
    },
    Zone: {
        type: String,
        required: true
    },
  
})

const zsmModal = mongoose.model("ditributor-zsms", zsmSchema)

export default zsmModal