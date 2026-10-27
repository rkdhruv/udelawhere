import pytest

from hub import synthetic


@pytest.fixture(scope="session")
def example(tmp_path_factory):
    """The example data: three mount sessions (left has the injected problems) and Orb stations."""
    return synthetic.make_example(tmp_path_factory.mktemp("example"))


@pytest.fixture(scope="session")
def bad_session(example):
    return example / "stray" / "left"


@pytest.fixture(scope="session")
def clean_session(example):
    return example / "stray" / "forward"
