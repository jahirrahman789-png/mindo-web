import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { firebaseStorage, isFirebaseConfigured } from './firebaseConfig';

export interface AttachmentUploadResult {
  url: string;
  name: string;
  size: string;
  type: 'image' | 'audio' | 'file';
}

export interface IStorageService {
  uploadAvatar(file: File | Blob, userId: string, onProgress?: (percent: number) => void): Promise<string>;
  uploadAttachment(
    file: File,
    conversationId: string,
    onProgress?: (percent: number) => void
  ): Promise<AttachmentUploadResult>;
}

class StorageService implements IStorageService {
  private formatSize(bytes: number): string {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  private detectFileType(file: File): 'image' | 'audio' | 'file' {
    if (file.type.startsWith('image/')) return 'image';
    if (file.type.startsWith('audio/')) return 'audio';
    return 'file';
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read file locally'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Uploads an avatar image to Firebase Storage at /avatars/{userId}/{filename}
   * Falls back gracefully to local Data URL in offline or unconfigured environments.
   * Persists immediately to local storage cache for instant resilience across refreshes.
   */
  async uploadAvatar(
    file: File | Blob,
    userId: string,
    onProgress?: (percent: number) => void
  ): Promise<string> {
    const rawFileName = 'name' in file ? (file as File).name : `avatar_${Date.now()}.jpg`;
    const cleanFileName = rawFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `avatars/${userId}/${Date.now()}_${cleanFileName}`;

    let resultUrl: string = '';

    if (isFirebaseConfigured() && firebaseStorage) {
      try {
        const storageRef = ref(firebaseStorage, storagePath);
        const uploadTask = uploadBytesResumable(storageRef, file, {
          contentType: file.type || 'image/jpeg',
        });

        resultUrl = await new Promise<string>((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snapshot) => {
              const progress = Math.round(
                (snapshot.bytesTransferred / snapshot.totalBytes) * 100
              );
              if (onProgress) onProgress(progress);
            },
            (error) => {
              console.warn('[MINDO Storage] Cloud avatar upload failed, using client fallback:', error);
              this.readFileAsDataUrl(file as File).then(resolve).catch(reject);
            },
            async () => {
              try {
                const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
                if (onProgress) onProgress(100);
                resolve(downloadUrl);
              } catch (e) {
                const fallbackUrl = await this.readFileAsDataUrl(file as File);
                resolve(fallbackUrl);
              }
            }
          );
        });
      } catch (err) {
        console.warn('[MINDO Storage] Error initiating avatar upload, using local fallback:', err);
      }
    }

    if (!resultUrl) {
      // Offline / Demo fallback
      if (onProgress) {
        onProgress(50);
        await new Promise((r) => setTimeout(r, 150));
        onProgress(100);
      }
      resultUrl = await this.readFileAsDataUrl(file as File);
    }

    // Persist to local storage cache for instant offline restore
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(`mindo_user_avatar_${userId}`, resultUrl);
      }
    } catch {
      // ignore
    }

    return resultUrl;
  }

  /**
   * Uploads a message attachment (image, audio, or document) to /attachments/{conversationId}/{filename}
   */
  async uploadAttachment(
    file: File,
    conversationId: string,
    onProgress?: (percent: number) => void
  ): Promise<AttachmentUploadResult> {
    const type = this.detectFileType(file);
    const size = this.formatSize(file.size);
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `attachments/${conversationId}/${Date.now()}_${cleanFileName}`;

    if (isFirebaseConfigured() && firebaseStorage) {
      try {
        const storageRef = ref(firebaseStorage, storagePath);
        const uploadTask = uploadBytesResumable(storageRef, file, {
          contentType: file.type,
        });

        const url = await new Promise<string>((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snapshot) => {
              const progress = Math.round(
                (snapshot.bytesTransferred / snapshot.totalBytes) * 100
              );
              if (onProgress) onProgress(progress);
            },
            (error) => {
              console.warn('[MINDO Storage] Cloud attachment upload failed, using local fallback:', error);
              this.readFileAsDataUrl(file).then(resolve).catch(reject);
            },
            async () => {
              try {
                const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
                if (onProgress) onProgress(100);
                resolve(downloadUrl);
              } catch (e) {
                const fallbackUrl = await this.readFileAsDataUrl(file);
                resolve(fallbackUrl);
              }
            }
          );
        });

        return {
          url,
          name: file.name,
          size,
          type,
        };
      } catch (err) {
        console.warn('[MINDO Storage] Error initiating attachment upload, using local fallback:', err);
      }
    }

    // Offline / Demo fallback
    if (onProgress) {
      onProgress(50);
      await new Promise((r) => setTimeout(r, 150));
      onProgress(100);
    }
    const localUrl = await this.readFileAsDataUrl(file);
    return {
      url: localUrl,
      name: file.name,
      size,
      type,
    };
  }
}

export const storageService = new StorageService();
