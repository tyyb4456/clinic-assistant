import uuid
from pathlib import Path

import pytest

from app.core.config import get_settings
from app.services.storage import UnsupportedFileType, upload_path


def test_upload_goes_under_the_clinic_folder_with_a_generated_name():
    clinic_id = uuid.uuid4()
    path = upload_path(clinic_id, "Fee List (new).PDF")
    assert path.parent == Path(get_settings().upload_dir) / str(clinic_id)
    assert path.suffix == ".pdf"
    assert "Fee List" not in path.name


def test_path_tricks_in_the_filename_are_ignored():
    clinic_id = uuid.uuid4()
    path = upload_path(clinic_id, "../../other-clinic/evil.pdf")
    assert path.parent == Path(get_settings().upload_dir) / str(clinic_id)
    assert ".." not in path.parts


@pytest.mark.parametrize("name", ["virus.exe", "page.html", "noextension", "archive.pdf.zip"])
def test_unsupported_file_types_are_rejected(name):
    with pytest.raises(UnsupportedFileType):
        upload_path(uuid.uuid4(), name)
