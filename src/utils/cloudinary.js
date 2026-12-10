import {v2 as cloudinary} from "cloudinary"
import fs from "fs"

// Configuration
cloudinary.config({ 
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME, 
    api_key: process.env.CLOUDINARY_API_KEY, 
    api_secret: process.env.CLOUDINARY_API_SECRET // Click 'View API Keys' above to copy your API secret
});

// removes the temporary local file only if it still exists
const removeLocalFile = (localFilePath)=>{
    try {
        if(localFilePath && fs.existsSync(localFilePath)){
            fs.unlinkSync(localFilePath)
        }
    } catch (error) {
        console.log("Could not remove temp file",localFilePath,error.message)
    }
}

const uploadOnCloudinary=async (localFilePath)=>{
    try {
        if(!localFilePath) return null
        //upload the path to cloudinary
        const response= await cloudinary.uploader.upload(localFilePath,{
            resource_type:"auto"
        })
        //file has been uploaded successfully
        removeLocalFile(localFilePath)
        // always hand back the https link so images work on https websites
        return { ...response, url: response.secure_url || response.url };
        
    } catch (error) {
        console.log("Cloudinary upload failed:",error.message)
        removeLocalFile(localFilePath) //remove the locally saved temporary file as the upload failed
        return null;
    }

}

const deleteOnCloudinaryVideo = async (oldFilePublicId) => {
  try {
    if(!oldFilePublicId) return null;
    // delete the file on cloudinary.
    const public_id = oldFilePublicId.split("/").pop().split(".")[0]
    const response = await cloudinary.uploader.destroy(public_id, { invalidate: true, resource_type: 'video'});
    console.log("File deleted on cloudinary", oldFilePublicId, "public_id", public_id);
    return response;
  } 
  catch (error) {
    console.log("Cloudinary video delete failed:",error.message)
    return error;
  }
};

const deleteOnCloudinaryImage = async (oldFilePublicId) => {
  try {
    if(!oldFilePublicId) return null;
    // delete the file on cloudinary.
    const public_id = oldFilePublicId.split("/").pop().split(".")[0]
    const response = await cloudinary.uploader.destroy(public_id, { invalidate: true, resource_type: 'image'});
    console.log("File deleted on cloudinary", oldFilePublicId, "public_id", public_id);
    return response;
  } 
  catch (error) {
    console.log("Cloudinary image delete failed:",error.message)
    return error;
  }
};

export {uploadOnCloudinary, deleteOnCloudinaryVideo, deleteOnCloudinaryImage}