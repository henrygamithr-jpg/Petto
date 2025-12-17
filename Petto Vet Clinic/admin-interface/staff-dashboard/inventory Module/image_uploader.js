import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-storage.js";

const storage = getStorage();

/**
 * Uploads an image file to a specified path in Firebase Storage.
 *
 * @param {File} file The image file to upload.
 * @param {string} path The storage path where the file should be saved (e.g., 'product_images').
 * @returns {Promise<string>} A promise that resolves with the public download URL of the uploaded image.
 * @throws {Error} If the upload fails for any reason.
 */
export async function uploadImage(file, path) {
    if (!file) {
        throw new Error("No file provided for upload.");
    }
    if (!path) {
        throw new Error("A storage path must be specified.");
    }

    // Create a unique filename to prevent overwrites
    const fileExtension = file.name.split('.').pop();
    const uniqueFileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExtension}`;
    const storagePath = `${path}/${uniqueFileName}`;

    const storageRef = ref(storage, storagePath);

    try {
        console.log(`Uploading ${file.name} to ${storagePath}...`);

        // Upload the file to Firebase Storage
        const snapshot = await uploadBytes(storageRef, file);
        console.log('Upload successful!', snapshot);

        // Get the public URL for the uploaded file
        const downloadURL = await getDownloadURL(snapshot.ref);
        return downloadURL;

    } catch (error) {
        console.error("Image upload failed:", error);
        // Re-throw the error to be handled by the calling function
        throw new Error(`Failed to upload image. Code: ${error.code}`);
    }
}