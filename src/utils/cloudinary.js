import {v2 as cloudinary} from "cloudinary"
import fs from "fs"

// Configuration
cloudinary.config({ 
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME, 
    api_key: process.env.CLOUDINARY_API_KEY, 
    api_secret: process.env.CLOUDINARY_API_SECRET // Click 'View API Keys' above to copy your API secret
});

const uploadOnCloudinary=async (localFilePath)=>{
    try {
        if(!localFilePath) return null
        //upload the path to cloudinary
        const response= await cloudinary.uploader.upload(localFilePath,{
            resource_type:"auto"
        })
        //file has been uploaded successfully
        // console.log("file is uploaded on cloudinary",response.url);
        fs.unlinkSync(localFilePath)
        return response;
        
    } catch (error) {
        fs.unlinkSync(localFilePath) //remove the locall saved temporary file as the upload option failed 
        return null;
    }

}

// cloudinary.v2.uploader.upload('https://res.cloudinary.com/demo/image/upload/getting-started/shoes.jpg', 
//             {public_id: 'shoes'},
//             function(error,result){console.log(result);});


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
    return error;
  }
};

const deleteOnCloudinaryImage = async (oldFilePublicId) => {
  try {
    if(!oldFilePublicId) return null;
    // delete the file on cloudinary.
    const public_id = oldFilePublicId.split("/").pop().split(".")[0]
    const response = await cloudinary.uploader.destroy(public_id, { invalidate: true, resource_type: 'raw'});
    console.log("File deleted on cloudinary", oldFilePublicId, "public_id", public_id);
    return response;
  } 
  catch (error) {
    return error;
  }
};

// for image resource-type raw
export {uploadOnCloudinary, deleteOnCloudinaryVideo, deleteOnCloudinaryImage}
