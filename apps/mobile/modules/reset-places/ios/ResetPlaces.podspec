Pod::Spec.new do |s|
  s.name           = 'ResetPlaces'
  s.version        = '1.0.0'
  s.summary        = 'Lugares cercanos de Apple Maps'
  s.description    = 'Busca gimnasios y lugares en Apple Maps, sin clave ni costo.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
