'use client';

import type { ChangeEvent, InputHTMLAttributes } from 'react';

type FolderInputProps = InputHTMLAttributes<HTMLInputElement> & {
  webkitdirectory?: string;
  directory?: string;
};

export default function FileUploader({
  onFiles,
  files = []
}: {
  onFiles: (files: File[]) => void;
  files?: File[];
}) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onFiles(Array.from(event.target.files || []));
    event.target.value = '';
  }
  const folderProps = { webkitdirectory: '', directory: '' } as FolderInputProps;
  return (
    <div className="drop-zone">
      <label className="block">
        Choose a folder or source files (up to 100 supported files, 1 MB each)
        <input
          {...folderProps}
          type="file"
          multiple
          accept=".js,.jsx,.ts,.tsx,.py,.java,.go,.rb,.php,.cs,.cpp,.c,.h,.html,.css,.json,.md,.txt,.sql,.sh"
          onChange={handleChange}
        />
      </label>
      {files.length > 0 && (
        <div className="mt-3 max-h-36 overflow-y-auto text-left">
          {files.map((file) => (
            <div key={`${file.name}-${file.webkitRelativePath}`}>
              {file.webkitRelativePath || file.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
