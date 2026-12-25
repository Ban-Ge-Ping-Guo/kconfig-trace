const examples = [
  {
    "version": 1,
    "symbol": "CONFIG_SCOPE",
    "requested": "y",
    "observed": "m",
    "events": [
      {
        "file": "base.config",
        "order": 1,
        "line": 3,
        "value": "y",
        "without": "n"
      }
    ],
    "replay": {
      "engine": "Kconfiglib",
      "value": "m",
      "visibility": "m",
      "direct": "BUS",
      "warnings": 0
    }
  },
  {
    "version": 1,
    "symbol": "CONFIG_SCOPE",
    "requested": "m",
    "observed": "m",
    "events": [
      {
        "file": "base.config",
        "order": 1,
        "line": 3,
        "value": "y",
        "without": "m"
      },
      {
        "file": "override.config",
        "order": 2,
        "line": 1,
        "value": "m",
        "without": "y"
      }
    ],
    "replay": {
      "engine": "Kconfiglib",
      "value": "m",
      "visibility": "y",
      "direct": "BUS",
      "warnings": 0
    }
  }
];